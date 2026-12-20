# Release acceptance plan

Use [the verification report](VERIFICATION.md) for executed coverage. The cases below include additional manual release checks. Keep any new test data synthetic.

## Phase A • Local verification

Use the README setup. Ensure .env is outside the archive and version control. Keep the Mistral key unset.

| Command from project root | Coverage |
|---|---|
| python -m pytest -q | Authentication, CRUD, file parsing, duplicate handling, financial invariants, concurrent seats, consent, mocked AI calls, cost and errors |
| npm --prefix web test | Node 24 pure data functions for metrics, search, scores, consent and rankings |
| npm --prefix web run build | TypeScript and Vite build |
| docker build -t enrolliq:pilot . | Deployment image build |

Run each command from a separate process. SQLite defaults to a temporary file. PostgreSQL tests create a random local database, reset only that database between tests and drop it on exit. Use the environment settings in VERIFICATION.md for that option. The Mistral boundary is replaced by a fake in tests/browser.py and tests/conftest.py.

## Phase B • Manual and integration cases

Capture a screen recording or sanitized evidence for findings. Validate each expected result. A fresh, unseeded database is useful for B01–B14.

| ID | PRD | Action | Expected result |
|---|---|---|---|
| B01 | R1 | Try a private route logged out, login with incorrect and correct credentials, open a second browser session and sign in. | Private route returns 401. Failed login grants no access. A second login to the same account supersedes the first. A different account remains signed in. |
| B02 | R1, R10 | Change password, attempt previous password, sign in with new one and logout. Try a POST without X-EnrollIQ. | Old credentials fail. Password rotation and logout revoke access. Missing header returns 403. |
| B03 | R2 | Load the dashboard without data. Toggle date ranges. | No division by zero or chart crash. Values are zero, empty lists are legible. |
| B04 | R3 | Download the import template. Upload a roster with two valid rows, one duplicated ID differing by case, a repeated formatted phone, a bad email and a row without a name. Repeat with XLSX. | Only valid unique rows are inserted. Rejections identify source rows. Reimport does not overwrite. Missing consent defaults off. |
| B05 | R3 | Upload an invalid workbook, 5 MB plus one byte, missing headers and 10,001 data rows. | Error feedback, no partial inserts for structurally invalid files. |
| B06 | R3 | Filter by department, year and search. Export and inspect as text including a name starting with =. Edit contact permission and delete an unlinked student. | Filters compose. CSV contains filtered rows and protects formula prefixes. Only unlinked records can be deleted. |
| B07 | R4 | Create a course at INR 1,500 with two seats. Try negative fees, zero seats, invalid dates, Upcoming and expired deadline. | Invalid data rejected. Inactive or expired courses unavailable to new registrations. |
| B08 | R5, R6 | Create an interested enquiry and convert at INR 1,500 with INR 100 discount and INR 400 received. | One enrollment and receipt, balance INR 1,000. Follow-up cleared. Conversion closes only that enquiry. |
| B09 | R5 | Change course fee to INR 1,800. Record an INR 250 installment for B08. Attempt a repeat using the old expected balance. | Original price remains 1,500. Balance is 750. Replay rejected. New registrations quote 1,800. |
| B10 | R5 | Attempt overpayment, zero payment and paid cancellation. Complete an enrollment. Cancel an unpaid one, register it again. | Invalid actions fail. Completion keeps its seat. Cancellation frees one seat. No duplicate live registration. |
| B11 | R2, R5 | Register a learner on a second distinct course. Inspect dashboard, course detail and exported payments. | Headcount does not increase twice. Course totals count registrations. Receipts and discounts reconcile. |
| B12 | R6 | Try converting on a full course and on an earlier date than the enquiry. Withdraw contact permission on a scheduled task. | Failed conversion leaves enquiry open and no receipt. The pending task disappears on withdrawal. |
| B13 | R5 | PostgreSQL only. Submit concurrent transactions from two tabs in the same session for the last seat using two learners. Repeat with two installments based on the same expected balance. | One request in each pair succeeds and one conflicts. Neither capacity nor the balance is exceeded. |
| B14 | R10 | Change logo to a trusted HTTPS URL and edit year label. Try to switch currency after a course exists. | Label and logo persist. Existing amounts cannot be relabeled. An unavailable key leaves normal operations accessible. |
| B15 | R2, R11 | In a separate fresh DB run python -m app.seed --demo. Try running it again. | Initial target metrics are 5,000 students, 850 enrolled, 4,150 non-enrolled, 17% conversion, 12 courses and 250 enquiries. Second seed refuses to append. |
| B16 | R3, R7 | With an approved mock provider, filter the roster, select 25 eligible students, target all open courses, run and repeat. | Batches respect configured size. Results show reasons, priority and a suggested action. Second identical analysis reuses results. Non-consenting, enrolled and declined matches are excluded. |
| B17 | R7 | Mock missing evidence, a bad course ID, duplicate refs, invalid scores, a timeout and an interrupted second batch. | Unknown when evidence absent. No invalid course or score stored. Earlier batches remain. Ambiguous failures retain estimated charges. Stop prevents later batches. |
| B18 | R7, R8 | Revoke permission while a mock analysis is pending. Review a different valid suggestion, draft an email, edit and copy it. | Revoked result is discarded. Draft is editable. Name is inserted locally when the placeholder is returned. No outbound communication is triggered. |
| B19 | R8 | Inspect the WhatsApp link for a dummy international number without opening it. Request a payment draft with no balance. | Encoded message URL and correct digits. No link when a phone is missing. Reminder blocked for settled accounts. |
| B20 | R9 | Use insights and ask about course demand. Inspect a mock request and ask for an individual student. | Aggregate context only. No secrets, student names, notes, arbitrary SQL or write access. Review factual accuracy and unsupported claims manually. |
| B21 | R10 | Set testing budget to zero and attempt uncached generation. Change AI_LEDGER to showcase and restart, then restore testing. | Budget rejection before dispatch. Independent usage and limits persist through restarts. Switching back does not reset the ledger. |
| B22 | R1–R10 | Inspect at 390, 768, 1280 and 1600 px. Use Tab, Enter and Escape. Try screen-reader labels, global search, sorting, pagination, validation and interrupted connections. | No inaccessible action or clipped dialog. Tables scroll within their container. Keyboard focus and error feedback are clear. |
| B23 | R11 | On an approved test deployment inspect /api/health, HTTPS cookies, response headers, JS assets, refresh on hash routes, restart and verify an existing record. | DB reachable, Secure and HttpOnly cookies, same-origin APIs, no key in public files, data survives restart. |

For browser AI mocks, run a separate local development instance with dummy key and positive dummy prices and stub the provider boundary in app.ai.httpx.post in a temporary harness, using tests/conftest.py as a reference. Never direct real student data to a mock service. Network-level mocks of /api/ai/* alone cannot exercise server-side accounting.

## College team checks

Use two browser profiles and separate sign-ins. Run `python -m tests.team_browser` against freshly built assets.

| ID | Check | Expected result |
|---|---|---|
| T01 | Upgrade a copy of the previous schema and sign in | The same administrator is Lead. Existing records and totals remain. |
| T02 | Create Admissions, Manager and Finance staff | Require a password change. Expired temporary passwords require a reset. Each account has independent access. |
| T03 | Compare API responses, buttons and direct requests with TEAM.md | Deny unauthorized writes. Finance receives no student contact data. |
| T04 | Assign a task, change progress, attempt a stale edit | Only authorized staff can access the task. The stale revision conflicts. |
| T05 | Change role, revoke, suspend, restore, reset | Previously issued sessions fail. Activity shows who acted. |
| T06 | Filter and export a report with repeat enrollments | Count unique learners, ignore cancellations and include later receipts. Compare print and CSV totals. |

## Phase C • Optional approved model smoke test

Obtain authorization to spend from the testing allocation. Confirm rates and JSON mode. Set a small temporary cap, e.g. USD 0.25, within the USD 10 testing ledger. Use synthetic students only. Run one small batch, one personalized draft, one summary and one chat query, checking the ledger after each. Compare reported token counts and provider charges. If a request times out or output is malformed, inspect the recorded charge before retrying. Restore the appropriate cap after review. Preserve the separate showcase allocation.

## Presentation rehearsal

On a fresh seeded demo, identify one consenting non-enrolled learner. Show dashboard totals, search that student's record, choose a relevant course and review a saved or approved live suggestion. Draft a message without sending. Create a follow-up, convert it and post a partial payment. Return to the dashboard and show the change from 850 to 851 enrolled learners, a matching increase in receipts and the new balance. Do not imply a synthetic response is a live prediction.

## Run report template

| Case | Environment and version | Observed result | Status | Evidence or issue | Retest |
|---|---|---|---|---|---|
| B01 | | | Pending | | |

Block release for authentication bypass, exposed secrets, duplicate financial entries, overbooking, unauthorized outreach, unbounded AI expenditure, migration loss or failure of the core registration workflow.
