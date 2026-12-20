# EnrollIQ | Product requirements
College team edition • One institution per deployment

## 1. Outcome and audience

A certificate-course coordinator should be able to import a roster, see the current enrollment picture, choose a small group for Mistral analysis, review suggested outreach, log an enquiry, convert it and take a manual payment in one workspace. The lead manages access, a manager coordinates work, Admissions handles interest and Finance records receipts. No student-facing account is required.

**Success scenario** — Starting with the synthetic roster, select 25 eligible students, generate ranked suggestions, inspect a reason, draft a message, schedule a follow-up and convert one student. Record a partial payment. The dashboard must reflect one more enrolled person, the payment amount and the unpaid balance. No outbound communication happens automatically.

## 2. Scope and acceptance criteria

| ID | Area | Required behavior |
|---|---|---|
| R1 | Access | A configured administrator signs in, can change their password and sign out. Private reads and writes require an authenticated session. No default production password. |
| R2 | Dashboard | Show roster size, enrolled and non-enrolled headcounts, course and enquiry counts, collected and outstanding fees and conversion. Visualize six months of enrollment activity, enrollment split, course volumes and revenue, departments and enquiry stages. List recent activity, due follow-ups and opportunities. Refresh after writes. |
| R3 | Students | Search by name, code or contact. Filter by department, year, enrollment and recommendations. Add, edit, view history, select multiple records and delete unreferenced students. Validate CSV or XLSX imports, provide a template and report rejected rows. Export filtered data. |
| R4 | Courses | Maintain name, category, description, fee, duration, prerequisites, instructor, dates, deadline, capacity and status. View roster, seats, collections, dues, enquiries and suggestions per course. Protect referenced records. |
| R5 | Enrollments | Select a student and course. Capture date, fee snapshot, discount, first payment, method and remarks. Support subsequent installments, completion, cancellation of unpaid registrations and filtered export. Prevent duplicate active records, overbooking, invalid discounts and overpayment. |
| R6 | Enquiries | Link a roster student and course, source, date, stage, notes, last contact and next follow-up. Highlight overdue items. Convert in a single transaction so a failed enrollment cannot close an enquiry. Add new contacts to the roster first. |
| R7 | Opportunity finder | Filter non-enrolled students by department and year. Select up to 50, optionally constrain to a course, and analyze in small batches. Rank by priority, show evidence, alternate course, suggested channel and next action. Allow an unknown result when evidence is insufficient. Retain valid results and indicate partial failures. |
| R8 | Drafts | Generate editable WhatsApp, email, phone, follow-up or payment text with tone selection. Copy or deliberately open WhatsApp where permitted. No automated delivery. Allow regeneration and follow-up creation. |
| R9 | Insights and assistant | On demand, summarize dashboard metrics and answer questions using bounded aggregate context. Show limitations when unavailable. The assistant cannot query arbitrary tables or change records. |
| R10 | Settings | Edit college name, logo URL, academic year label, currency display and admin profile. Show configured model, key availability, budget, estimated consumption, request and token counts and batch size. Keep secrets server-side. |
| R11 | Delivery | Provide reproducible setup instructions, Render configuration, opt-in synthetic data, automated test source and a manual acceptance plan. Verify builds, API and browser workflows locally. The owner deploys to Render. |

## Team requirements

| ID | Area | Acceptance criteria |
|---|---|---|
| R12 | Staff | Preserve lead access on upgrade. The lead can provision Manager, Admissions and Finance accounts, reset temporary passwords, revoke sessions and suspend or restore staff. Enforce [the role matrix](TEAM.md) at the API. |
| R13 | Tasks | The lead and managers can assign tasks and deadlines. Staff see their own work and can update progress. Reject stale edits. |
| R14 | Activity | The lead can filter and page through actor, action, resource and time for recorded events. |
| R15 | Reports | Filter by date joined, department and course. Count unique students, group registrations and calculate balances. Allow CSV export and printing. |

## 3. Operating rules

- One lead, three staff roles and one concurrent session per account. Academic year is a display label. Metrics cover all stored records unless a chart or list states otherwise. Dates use the server's configured calendar, UTC by default.
- A learner with at least one non-cancelled registration, including completed study, counts once as enrolled. Conversion is this headcount divided by roster size. A student can take multiple courses. One course record represents one intake. Completed registrations still use a place. Cancelled registrations are excluded from seat and balance calculations.
- A course is open when active, before or on its optional registration deadline and end date, with space left. The college verifies prerequisites manually. Price changes affect new sales only. Use two-decimal amounts, one ledger currency and no FX conversion. Outstanding equals snapshot price less discount and recorded payments. Payments are append-only. Refunds and payment reversals are outside this release.
- Enquiry stages are new, contacted, interested, follow-up later, no response, not interested and enrolled. A follow-up is overdue before today if still open. Enrolled is assigned by conversion. A declined course is excluded from targeted recommendations. Contact permission defaults to off and can be withdrawn.
- Score bands are very high (90–100), high (80–89), medium (50–79), low (0–49) and unknown. Scores are review priorities, never calibrated probabilities. Do not use them for admissions, pricing, scholarships or adverse decisions. No outreach without human review.
- Import rows need a stable student code and name. Match duplicates on code and nonempty email or phone. Never overwrite existing students during import. Real data requires college approval, appropriate notice, retention controls and processor review.

## 4. AI and cost boundaries

Mistral is the only external model provider. Use the chat completions API from the server. No subscription scraping, training pipeline or background analysis. Exclude direct identifiers and private notes from model inputs. Use temporary student references and limited course and interest context. Treat free text as untrusted. Validate returned identifiers and scores. Recheck consent and course availability before using results. Never imply a model inferred a student's financial position or protected characteristics.

Track testing and showcase as separate ledgers, each with a maximum estimated USD 10 allocation. The operator chooses the active ledger in deployment configuration and supplies current model prices. Reserve estimated cost before dispatch, reconcile usage after responses and stop when insufficient budget remains. Actual invoices are controlled by the provider. Use provider-side limits where available. No key or no budget must leave normal CRUD, reporting and data export available.

## 5. Delivery design

React and TypeScript with Vite, Tailwind, Lucide and Recharts. FastAPI, SQLAlchemy, PostgreSQL, OpenPyXL and a single same-origin Render service. SQLite is allowed for local development. Use reusable accessible controls, clear loading and error states, responsive navigation, searchable tables, explicit destructive confirmations and a Neubrutalist visual system with dark outlines, paper backgrounds, saturated pastels and bold display type.

Core data consists of a lead, staff, tasks, activity, students, courses, enrollments, payments, enquiries, recommendations and usage, plus persistent settings as needed. Use database constraints and serialized writes for contested resources. Keep production credentials out of browser code, logs and source. Back up PostgreSQL before real use.

## 6. Pilot and release gates

Provide optional fictional data with 5,000 students, 850 enrolled learners, 12 courses and 250 enquiries. The release checklist covers the full journey, authorization, malformed imports, concurrent seat and payment attempts, unavailable AI, estimate caps, responsive layout and PostgreSQL persistence. Run mock-based tests before any separately approved live API use. Confirm current prices, provider privacy terms, college consent policy and hosting configuration before using real records.

Deferred features include automated campaigns, online payments, refunds, certificates, attendance, multi-college access, custom roles, public pages, autonomous agents, forecast models and custom task stages. No production launch or live API spending is part of this programming handoff.
