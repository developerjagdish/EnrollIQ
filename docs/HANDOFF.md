# Administration and technical guide

See [TEAM.md](TEAM.md) for upgrades, account permissions and rollback. For launch instructions see [RENDER.md](RENDER.md). For current results see [VERIFICATION.md](VERIFICATION.md).

## Setup and deployment

| Variable | How it is used |
|---|---|
| APP_ENV | development locally, production in Docker. Production requires PostgreSQL and sets Secure cookies. Use HTTPS in production. |
| DATABASE_URL | Dedicated database connection string. Accepts postgresql://, postgres:// or postgresql+psycopg://. Supply the host's required TLS settings, e.g. sslmode=require. Use SQLite for local development only. |
| ADMIN_EMAIL, ADMIN_PASSWORD | Bootstrap only when there is no admin row. Never bake values into the image. The Settings screen updates stored login information. |
| AI_LEDGER | testing or showcase. Each has an independent persisted budget and usage history within a database. |
| MISTRAL_MODEL | Example alias mistral-small-latest. Confirm it supports JSON mode on the account. Pin a model version for a consistent demonstration when available. |
| MISTRAL_API_KEY | Optional server secret. Leave empty to disable external generation. |
| MISTRAL_INPUT_USD_PER_MILLION, MISTRAL_OUTPUT_USD_PER_MILLION | Positive decimal dollar rates per million tokens. Get both from the current Mistral pricing page for the exact model. Blank or zero disables generation. |
| PORT | Injected by Render. Docker defaults to 8000. |

1. Complete local verification first. Use the app's folder as the root of a private repository. Include web/package-lock.json. Exclude .env, databases, imported files, dependencies and build artifacts.
2. Create a dedicated PostgreSQL database with backups. Use a restricted application role with permission to create tables in its schema. Prefer a direct connection for this pilot. For a demo, seed a separate empty database once from a trusted terminal with its connection string and matching admin bootstrap environment. No file should be written to Render's ephemeral disk for persistence.
3. After deployment authorization, create a Render Blueprint from render.yaml or a Docker web service with the provided Dockerfile. Check availability and terms of the free instance type before provisioning. The blueprint does not provision PostgreSQL. Supply the six unsynced values listed in RENDER.md. Keep a single instance and worker for this pilot. Avoid scaling before redesigning the login throttle and schema startup.
4. Wait for /api/health to return HTTP 200. It checks database connectivity only. Visit the HTTPS root, verify login and static assets and run the smoke checks. Restart once and confirm persistent records. Verify password rotation. Do not reuse development passwords.
5. Review the testing ledger before switching AI_LEDGER to showcase in the Render environment. Redeploy to apply changes. Check that the intended ledger is displayed. Schedule the demo close to seeding, since registration deadlines begin 14 days after seeding. Recheck provider rates and actual spend.
6. Roll back app changes by redeploying the previous known-good image after checking schema compatibility. Back up the database separately. The ORM creates missing tables but does not migrate existing tables. Introduce versioned migrations before a schema change. Do not delete the database to fix login or schema problems.

## Operator workflow

1. Sign in. Set college, optional trusted HTTPS logo, year label, currency and admin email. Currency locks while courses exist. Use a dedicated local ledger currency. All amounts sent to the API are integer hundredths, e.g. INR 1,500 is 150000. The UI handles decimal entry and formatting.
2. Create one course per intake. Use a unique title such as Python · April 2027. Choose Active and ensure the deadline/end date permit enrollment. Eligibility is verified by staff. A future start is allowed. Changing the catalog clears cached AI suggestions.
3. From Students choose Import. Download the template. CSV must be UTF-8. The XLSX reader uses the first sheet. Keep the first row as headers and use text cells for codes and phones. Supported fields are code, name, email, phone, department, year, semester, interests, previous, consent and notes. Code and name are required. Omitted consent is false. Use yes or no. Use country codes for WhatsApp. Maximum 5 MB and 10,000 data rows per upload. The workbook expansion limit is 25 MB. Valid rows are inserted. Duplicate codes, emails and phone numbers are skipped. Download the error list and correct rejected rows. Use values, without formulas. CSV exports protect spreadsheet formula prefixes and contain sensitive information.
4. Select eligible students or filter in AI Intelligence. Choose up to 50. The filter controls which selected students run. A course target of zero means compare all available courses. The saved table defaults to that target and can be limited to the selected group. Review reasons and alternatives. Confirm current consent and contact preferences before any outreach. Draft, edit, copy or open WhatsApp manually. Opening that link shares the number and draft with WhatsApp. Seed students have no phone numbers to avoid accidental real outreach.
5. Start an enquiry from a profile or recommendation. Use an existing enquiry when available to avoid duplicate leads. The bell shows pending tasks due today or earlier. Converting an enquiry closes that specific record and clears its follow-up. Independent registrations do not automatically close unrelated enquiries. Enrolled enquiries retain their historical conversion even if an unpaid registration is cancelled later.
6. For each manual receipt check the currency, student, course, balance and amount before saving. Payment records are append-only. A changed balance causes a conflict. For a lost response refresh and inspect payment history before retrying. There is no refund, void or reversal tool. Only unpaid registrations can be cancelled. Use a separately governed correction process before accepting real money.
7. Export filtered registrations for reconciliation. The dashboard counts distinct learners across active and completed registrations. Course volume counts registrations. Revenue is the sum of posted payments. The six-month trend counts registrations by join month. Recent enquiries sort by creation order. Dates use UTC. Refresh after the day changes or after another tab writes.

## Integration contract

The frontend and API use the same origin. The browser submits X-EnrollIQ with value 1 on mutations, including login. The server does not enable cross-origin reads. The authenticated token is an opaque random HttpOnly SameSite Strict cookie with an eight-hour lifetime and a server-side SHA-256 digest. Login limits failed and in-flight attempts to ten per minute per observed client IP in one process. Check proxy IP handling before exposing real data. The client downloads an authenticated snapshot after login and mutations, derives reports in memory and uses hash routes. No roster is intentionally persisted to browser storage.

All paths below start with /api. JSON is the default. Request fields are defined in app/forms.py and app/ai.py. Examples for a new intake and an enrollment follow the route table.

| Method and path | Behavior |
|---|---|
| GET /session | Check current session and expiry. |
| POST /ai/connection | Verify account and model availability without generating text. |
| GET /health | Public DB ping |
| POST /login, POST /logout | Login takes email and password. Logout revokes the current server session. |
| GET /state | Role-scoped snapshot, account and permissions. See TEAM.md for field visibility. |
| GET /work | A smaller snapshot of the current account, visible team and assigned work. |
| POST /team, PUT /team/{id} | Lead creates or updates staff. Use the current revision for updates. |
| POST /team/{id}/reset, POST /team/{id}/revoke | Set a temporary password with the current revision or revoke a staff session. |
| POST /tasks, PUT /tasks/{id} | Lead and Manager assign or edit work. Include revision on edit. |
| PUT /tasks/{id}/progress | Update status with current revision. Checks assignment and role. |
| GET /activity | Lead event history. Optional actor, resource and before filters. Pages hold 50 events. |
| PUT /settings, PUT /password | Replace settings. Password change requires current and new and signs out. |
| POST /students, PUT or DELETE /students/{id} | Create, replace or remove a student. Linked history blocks removal. |
| POST /import | Multipart form field file. Returns added count and row errors. |
| POST /courses, PUT or DELETE /courses/{id} | Catalog. Destructive removal blocked by linked history. |
| POST /enquiries, PUT /enquiries/{id} | Roster and course links become fixed at creation. Enrolled is set through conversion. |
| POST /enrollments | Includes expected_fee, optional enquiry_id, discount and first payment. |
| PUT /enrollments/{id} | Update status and remarks. Cancelled is terminal. |
| POST /enrollments/{id}/payments | amount, expected_due and method. |
| POST /ai/analyze | ids, target and refresh. Per-request count limited by batch setting, maximum 10. Returns saved, cached, unknown and failed IDs. |
| POST /ai/draft | student_id, course_id, kind and tone. Returns editable text. |
| POST /ai/insights, POST /ai/ask | Aggregate insights take no fields. Ask takes question and optional history of up to four strings. |

```json
{"name":"Python · April 2027","fee":150000,"capacity":60,"status":"Active"}
```

```json
{"student_id":42,"course_id":3,"date_joined":"2026-12-12","expected_fee":150000,"discount":10000,"paid":40000,"method":"UPI","enquiry_id":7}
```

Use actual IDs and dates from the current database. Error responses contain a detail string. Typical statuses include 401 for sign-in, 402 for budget, 403 for missing request header, 404 for absent records, 409 for conflicts, 413 for file size, 422 for invalid fields, 429 for throttling, 502 for provider failures and 503 for missing configuration.

## AI boundaries and spending

Settings can GET the model list from /v1/models. The only text generation endpoint is https://api.mistral.ai/v1/chat/completions. The browser never sees the key. Opportunity scoring sends temporary reference numbers, interests, prior learning, relevant enquiry stages and allowed catalog details. Names, roster codes, departments, year, contact fields and private notes are excluded. Free text can still contain identifiers. Basic phone and email masking cannot anonymize arbitrary prose. No automated outreach, raw SQL generation or model tools. Keep personal data out of chat and course text. All AI output needs review.

The browser dispatches sequential batches. Leaving the page or stopping prevents later batches. A request in progress may still finish and cost money. Unchanged results reuse a fingerprint of the model, evidence and matching catalog. Student and enquiry edits invalidate that learner's suggestions. All catalog changes clear saved results. A malformed response can fail one batch. Unmatched references are skipped. No evidence leads to unknown without a provider call. The assistant sees aggregate counts, revenue, outstanding balances, enquiry stages and up to 60 courses. It cannot retrieve a person's records. Messages and chat are transient.

Budget settings are integer USD cents with a maximum of 1,000 per ledger. The usage table records millionths of a dollar. Before dispatch a short locked transaction reserves the estimated cost of UTF-8 prompt bytes plus 256 overhead tokens and the maximum output. When usage arrives, the estimate is replaced by the rounded-up cost of reported tokens. Ambiguous failures retain reservations. Do not blindly retry or clear them. Compare usage_log with the provider console and investigate uncertain or reserved rows. Setting the active budget to zero stops new calls. Remove the key to disable live AI entirely.

These are application estimates. Model alias changes, rate changes, provider fees, other consumers of a key, multiple databases or database resets can cause actual spend to differ. Apply provider-side limits where possible. One database tracks both ledgers. Do not assume a separate deployment shares a cap unless it uses the same database.

## Intentional pilot limits

One lead with separate staff accounts, client-side filtering of role-scoped data and a short global write lock. The initial schema has no migration history, immutable audit trail, self-service password recovery, backup jobs or automated retention purge. There is no payment gateway, outreach scheduler, email transport, public portal, predictive training or continuous model monitoring. Dashboard department and enquiry breakdowns use horizontal bars. Reusable controls use Tailwind and Radix dialogs directly. Before expanding access, plan roster pagination, privacy review, audit and recovery procedures. Validate the app on real infrastructure before production.
