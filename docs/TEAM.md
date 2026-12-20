# EnrollIQ | College administration

One deployment serves one college. The current administrator becomes the **Lead**. Each employee uses an individual account at the same sign-in page. A new login replaces only that person's session. Passwords stay on the server as Argon2 hashes.

## Upgrade the existing Render service

1. Record the currently deployed commit and take a restorable PostgreSQL backup. Check that the service points to the intended database and can create tables. Rehearse the release against a disposable copy first.
2. Keep the existing Docker service, domain, database URL and Render environment. No new secrets or separate email service are required. Deploy the reviewed release from the service's connected branch. Keep one worker and one instance.
3. Startup creates the missing `staff`, `work_items` and `activity` tables. The previous tables and lead credentials stay in place. Do not seed an existing database. On a brand-new database only, startup creates the lead from `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
4. Check `/api/health` over HTTPS. Sign in with the current administrator's credentials. Look for **Lead administrator** in the sidebar, then compare roster size, enrollments and fee totals with the prior release. Confirm the college name, currency and AI ledger. Refresh older browser tabs.
5. Add one test staff account, complete its first sign-in in a separate browser profile and verify its permissions. Test the sign-out control and check Activity. Suspend the test account when finished.
6. To roll back, pause edits and redeploy the prior commit against the same database. The prior app ignores the three added tables. It cannot manage staff sessions or record team activity. Revoke staff sessions before rollback. Keep the backup and any new work. Restoring an older database discards intervening writes and requires reconciliation.

**Credential changes**. Use Settings to change the existing lead password. Updating the bootstrap variables alone leaves the database password unchanged. If a secret has been shared, rotate it with the issuing provider, update Render and confirm the old credential no longer works. Keep the recovery process with a designated college owner.

## Set up staff

In **Team → Add member**, enter the employee's name, unique email, role and a unique temporary password of 12–256 characters. Share it privately. The employee has 24 hours to sign in, set a different password, then sign in again. Until setup finishes, the employee can only change the password or sign out. There is no public registration or automatic email.

| Capability | Lead | Manager | Admissions | Finance |
|---|---|---|---|---|
| View catalog and reports | Yes | Yes | Yes | Yes |
| Manage course intakes and registration status | Yes | Yes | No | No |
| View and edit roster, import and handle enquiries | Yes | Yes | Yes | No |
| Register a learner | Yes | Yes | Listed fee only | No |
| Apply discounts during registration | Yes | Yes | No | No |
| Review enrollment balances | Yes | Yes | Yes | Yes |
| Record payments | Yes | Yes | No | Yes |
| Use Mistral tools within the shared budget | Yes | Yes | Yes | No |
| Assign and reassign tasks | Yes | Yes | No | No |
| View and update task progress | All | All | Assigned | Assigned |
| Manage accounts, inspect Activity, change institution settings or delete eligible records | Yes | No | No | No |
| Change own password | Yes | Yes | Yes | Yes |

Finance receives names, codes and departments for people with enrollment records, including historical registrations. Student contact details, enrollment remarks, roster notes, suggestions and enquiries are withheld. Admissions can see payment history. Share only appropriate details in tasks, course descriptions and payment references.

- **Manage** changes a member's name, email, role or active status and ends the existing session. Staff cannot promote themselves or create another lead.
- **Reset password** immediately replaces the prior password and opens a fresh 24-hour setup window. A reset does not restore a suspended account.
- **End session** revokes access on the server. A new sign-in is possible with valid credentials. Use **Suspend** for ongoing restrictions. Reassign open tasks before offboarding. Staff history stays available.
- Sessions last up to eight hours. The server checks authorization on each private request. A visible workspace refreshes task and account data about every 30 seconds and on tab return. Use Refresh for changes made by other users to the roster or fees.

## Daily workflow

The lead reviews due items on Dashboard. In **Tasks**, assign an owner, priority and deadline, for example “Reconcile April course receipts”. A staff member opens their card and changes its status from To do through In progress to Done. The lead can filter by owner or overdue work. When someone else changes the same account or task, refresh and review the new version before retrying.

In **Reports**, select enrollment dates, department and course. The range includes both endpoints. A learner in two courses counts once under Students and twice across the course registrations. Net fees equal listed fees less discounts. Received includes all recorded payments on the selected registrations, even later payments. Outstanding is the difference. Cancelled registrations are excluded. Use Export CSV for analysis or Print for a PDF through the browser.

In **Activity**, filter by person or record type. The log stores the actor, role, time, action, category and record reference for supported operations, including sign-ins, changes, imports and AI requests. It omits passwords and request bodies. It does not capture every read or local download. Database administrators can change rows, so use independent monitoring for formal compliance.

## Operating boundaries

The application loads a role-specific snapshot and serializes short writes. Check capacity on expected infrastructure before broad rollout. Test backups, restore access, contact policy, retention, AI provider terms and shared-IP throttling with the college. This release uses fixed roles and one institution per database. It provides no SSO, MFA, payment gateway or automated outreach. AI costs count against the existing shared ledger. Keep a separate spend limit with the provider.
