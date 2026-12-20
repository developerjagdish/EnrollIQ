# EnrollIQ

A single-college certificate program console. Import the student roster, manage intakes, follow up on enquiries, register students and record payments. Optional Mistral features prioritize outreach for review, draft messages and explain aggregate performance.

**College team edition** · Existing installations keep the current administrator as Lead. Start with [the upgrade and staff guide](docs/TEAM.md) for backups, permissions, account setup and rollback. The lead can create staff accounts, assign deadlines and review activity. Reports include course and department filters, CSV download and printing.

**New installation · enrolliq.cv** — Start with [the Render launch guide](docs/RENDER.md). Read [the verification report](docs/VERIFICATION.md) for the tested environment and remaining live checks. See also [the operating manual](docs/HANDOFF.md), [requirements](docs/PRD.md) and [acceptance checklist](docs/ACCEPTANCE.md).

[![College workspace with synthetic enrollment data](docs/dashboard.png)](docs/TEAM.md)

[Team management](docs/team.png) · [Mobile dashboard](docs/mobile.png) · [Staff sign-in](docs/login.png)

## Local setup

Use Python 3.12, Node 24 and npm. Run commands from the extracted EnrollIQ directory in a POSIX shell.

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
cp .env.example .env
npm --prefix web ci
```

Set ADMIN_EMAIL and a unique ADMIN_PASSWORD of 12–256 characters in .env before first startup. Use a valid email with a real domain format. Keep secrets out of source control. Choose a dedicated empty database. The local default creates enrolliq.db in the working directory. Tables are created on first start. The admin is created once and the password is hashed with Argon2. Later environment changes do not replace the stored credentials.

Optional, before starting the server, populate an **empty demo database** with fictional records. Never point the seed command at a real institution's database.

```sh
python -m app.seed --demo
```

Start the API and Vite in separate terminals. Run the API in the activated Python environment.

```sh
python -m uvicorn app.main:app --reload --port 8100
```

```sh
npm --prefix web run dev
```

Open the local URL printed by Vite, normally http://localhost:5173. It proxies /api to 127.0.0.1:8100. The development OpenAPI explorer is at http://127.0.0.1:8100/docs. For single-service local use, run the frontend build before starting FastAPI, then use http://127.0.0.1:8100. Restart FastAPI after building assets.

## Before handing real data to the system

- Get college approval for data fields, processing, contact rules and retention. Start with synthetic records. Keep personal identifiers out of free text used for AI. Do not upload live records into a demonstration deployment.
- Each college has one lead and individual staff accounts. A new login replaces that account’s prior session. Use HTTPS, a private database, access restrictions and backups. Choose the currency before adding courses. The year in Settings is a label.
- Keep external AI disabled until rates, model availability, spending limits and data terms are verified. No provider API key or subscription is included. The web bundle does not need secrets.
- For release instructions, configuration, operations and limitations, see [HANDOFF.md](docs/HANDOFF.md). Run the [acceptance plan](docs/ACCEPTANCE.md) before presenting the product.

## Reproduce checks

```sh
python -m pytest -q
npm --prefix web test
npm --prefix web run build
python -m pip install playwright
# If Chromium is missing, install it with python -m playwright install chromium
python -m tests.browser
python -m tests.team_browser
docker build -t enrolliq:pilot .
```

The first two commands run the authored test suites. The third type-checks and compiles the browser app. Both browser scripts start isolated servers. The second drives independent lead and staff sessions in Chromium. The last command builds the same multi-stage container specified for Render. None of these commands require a live Mistral key.

## Project map

| Path | Contents |
|---|---|
| app/db.py | ORM schema, credentials initialization, UTC helpers and write locks |
| app/forms.py | Request contracts and validation |
| app/main.py | Sessions, settings, read snapshot, static files and API routing |
| app/access.py, app/team.py | Server permissions, member onboarding, assignments and activity history |
| app/records.py | Imports, roster, courses, enquiries, conversions and payments |
| app/ai.py | Prompt construction, filtering, model calls, cost ledger and cache |
| app/seed.py | Explicit synthetic demo generator |
| web/src/main.tsx | Sign-in, navigation, workspace context and global search |
| web/src/data.ts | Types, API client, derived totals, priority bands and CSV export |
| web/src/Workspace.tsx, report.ts, college.css | Team, task board, activity and registration reporting |
| web/src/Dashboard.tsx | Metrics, trends and activity panels |
| web/src/Lists.tsx, Records.tsx | Tables, filters, profiles, forms and import UI |
| web/src/Intelligence.tsx, Settings.tsx | Batch runner, review, assistant and configuration |
| web/src/ui.tsx, style.css | Shared controls, Radix dialogs and responsive styling |
| tests/, web/tests/ | Python API tests and Node data logic tests |
| docs/ | Product requirements, operational handoff and manual verification |
| Dockerfile, render.yaml | Container build and single-service Render blueprint |
