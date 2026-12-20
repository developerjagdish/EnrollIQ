# Launch EnrollIQ on enrolliq.cv

This distribution contains a single Docker web service. It includes the compiled browser application at image build time. The database lives separately. No service, domain ownership or billing is included in this archive.

## Existing deployment

Follow [the college upgrade guide](TEAM.md). Keep the current Render service and PostgreSQL database. Check backups before deployment. The lead uses their current sign-in and creates staff accounts inside Team. No new environment variables are required. The remaining steps cover a fresh installation.

## 1. Prepare credentials

Use a fresh private PostgreSQL database on Render or another provider such as Neon. Choose the same region as the web service where possible. Enable backups and test restoration before accepting real data. For a showcase check current free tier availability, cold starts and expiry. For ongoing use choose a persistent, backed-up plan.

In Render, supply these six values to the Blueprint. Never put them in the repository.

| Name | Value |
|---|---|
| DATABASE_URL | PostgreSQL connection URL with write and table creation permissions. Use the internal URL for a same-region Render database or the external provider's recommended TLS URL. |
| ADMIN_EMAIL | Login email for the initial administrator |
| ADMIN_PASSWORD | Unique password, 12–256 characters |
| MISTRAL_API_KEY | Key from the Mistral console, restricted to this project |
| MISTRAL_INPUT_USD_PER_MILLION | Current USD rate for one million input tokens for the selected model, as a plain decimal |
| MISTRAL_OUTPUT_USD_PER_MILLION | Corresponding output rate |

Check [Mistral pricing](https://mistral.ai/pricing) for the exact model. Default MISTRAL_MODEL is mistral-small-latest. Use a supported chat model with JSON mode. For a deployment without AI, create the Docker web service manually with APP_ENV=production and just the first three values. AI budgets are estimates. Apply separate provider limits when available.

## 2. Deploy the repository

1. Extract the ZIP. Put the contents of the EnrollIQ folder at the root of a private Git repository. Include the hidden ignore files, Dockerfile, requirements.lock, web/package-lock.json and render.yaml. Do not commit .env.
2. In Render, choose New → Blueprint and connect the repository. Review the proposed web service. The blueprint specifies the free web instance, Docker, /api/health, testing ledger and enrolliq.cv. It does not purchase a domain or create a database. Confirm any plan or cost changes shown by Render. If a service name is already taken, choose an available name. For manual deployment, use Docker with the root Dockerfile and no custom build or start commands.
3. Enter the values above, deploy and wait for the health check. The startup process creates the tables and first admin once. The initial password is hashed. Changes to bootstrap environment variables do not reset an existing admin.
4. Confirm sign-in on the assigned onrender.com URL. The cookie is host-specific, so sign in again after switching domains. New logins revoke that account’s prior session.

## 3. Point your domain at Render

In Settings → Custom Domains, confirm enrolliq.cv is present or add it. At your DNS provider use the exact targets Render displays. For the root (@), use the supported ALIAS, ANAME or flattened CNAME to the service hostname if offered. Otherwise use the A record provided by Render. Resolve conflicts with existing web records without changing email records. Add a www CNAME to the service hostname if Render lists www. If your DNS provider supports proxying, use DNS-only during verification. For a restrictive CAA policy follow Render's certificate instructions.

Select Verify in Render. Wait for the certificate, then load https://enrolliq.cv/api/health and confirm the JSON ok flag. Verify https://enrolliq.cv loads over HTTPS without a certificate warning. [Render custom domain guide](https://render.com/docs/custom-domains)

## 4. First sign-in and demonstration

- Open Settings. Set the college name, year label, administrator name, optional trusted HTTPS logo and currency before adding courses. Select Check connection to query the Mistral model list without generating text.
- Leave AI_LEDGER=testing for development. Set the budget in Settings, up to USD 10 per ledger. Change AI_LEDGER to showcase in Render and redeploy for the presentation. Verify it before spending.
- Start empty for real use. For a demonstration only, run python -m app.seed --demo once against a separate empty database. On plans without shell access, run the command locally with the external database URL in a private .env. The roster is synthetic, registration deadlines are relative to the seed date and no external messages are sent.
- Add your courses and import students using docs/student-template.csv. Confirm contacts and consent before generating drafts. Verify a small synthetic example and the provider's reported cost before analyzing larger groups.
- Subsequent deploys are manual. Retain the PostgreSQL database across releases and back it up before changing schemas.
