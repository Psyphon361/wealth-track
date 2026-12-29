# Deploying Wealth Tracker

Two Vercel projects from this one repo (`api/` and `web/`) plus the Neon `production` branch. All on free tiers.

```
Browser ──> web (Next.js, Vercel) ──/api/* proxy + Bearer token + X-API-Key──> api (FastAPI, Vercel, iad1) ──> Neon production (AWS us-east)
```

The browser only ever talks to the web project. The web project keeps the sign-in cookies, then forwards API calls to FastAPI with the access token and a secret key. FastAPI rejects any request without that key.

## 1. Prerequisites

- Vercel account connected to GitHub (repo `Psyphon361/wealth-track`).
- Neon project with a `production` branch.
- Local API venv set up (`api/.venv`), see `api/README.md`.

## 2. Generate secrets

```bash
openssl rand -hex 32   # use as API_KEY
openssl rand -hex 32   # use as JWT_SECRET
```

Keep both in a password manager. Sign-in is by Google or a passkey, so there is no login password to set or store (see Auth rollout below).

## 3. Create the tables on the production branch

1. Neon console → **Connect** → branch **production** → copy the **direct** (non-pooled) connection string.
2. From `api/`:

```bash
DATABASE_URL='<production direct connection string>' .venv/bin/alembic upgrade head
DATABASE_URL='<production direct connection string>' .venv/bin/alembic current
```

`alembic current` should print `0012 (head)`. Repeat this step whenever a new migration is added.

## 4. API project (FastAPI)

1. Vercel → **Add New… → Project** → import `Psyphon361/wealth-track`.
2. **Root Directory:** `api`. Framework preset: FastAPI (auto-detected; no build command needed).
3. **Environment variables** (Production):
   - `DATABASE_URL` = Neon production **pooled** connection string (host contains `-pooler`, keep `?sslmode=require`).
   - `API_KEY` = the first secret from step 2.
   - `JWT_SECRET` = the second secret from step 2 (signs access tokens; sign-in fails without it).
   - `ALLOWED_EMAILS` = comma-separated emails allowed to create an account by Google sign-in (invite list), e.g. `you@example.com`.
   - `CRON_SECRET` = a new value from `openssl rand -hex 32` (bearer token for the daily AMFI cron).
   - `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` = from the Google client (section 5b). Without them the Google button says "isn't configured".
   - `WEB_BASE_URL` = the web app's https address, no trailing slash, e.g. `https://wealth-track-nu.vercel.app`. Required for passkeys (SPEC §7 "Passkeys"): unset, the passkey endpoints answer 503 "Passkeys aren't available". Passkeys are bound to this domain, so a passkey added on the production address does not work on another domain (or on localhost), and changing this value means adding passkeys again.
   - No mail variables are needed.
4. Deploy. The function region is pinned to `iad1` by `api/vercel.json` (next to Neon us-east).
5. Check (replace with your API URL):

```bash
curl https://<api-project>.vercel.app/api/health      # {"status":"ok"}
curl -i https://<api-project>.vercel.app/api/dashboard # 401 Unauthorized
```

## 5. Web project (Next.js)

1. Vercel → **Add New… → Project** → import the same repo again.
2. **Root Directory:** `web`. Framework preset: Next.js.
3. **Environment variables** (Production):
   - `API_KEY` = same value as the API project.
   - `API_URL` = `https://<api-project>.vercel.app` (no trailing slash, no `/api`).
   - The old password-gate variables `APP_PASSWORD` and `SESSION_SECRET` are no longer read. Remove them as the last step of the Auth rollout.
   - `GOOGLE_CLIENT_ID` = the same client ID as the API project (no secret here). Optional `APP_ORIGIN` = `https://wealth-track-nu.vercel.app`, so the redirect URI does not depend on which deployment URL is used.
4. Deploy. Then **Settings → Functions → Function Region** → `Washington, D.C. (iad1)` and redeploy, so the proxy sits next to the API.

## 5b. Google sign-in setup (one-time)

Google sign-in creates accounts (for emails on `ALLOWED_EMAILS`) and is the way in until a passkey is added. Steps in the Google Cloud Console:

1. **OAuth consent screen:** user type **External**; app name `Wealth Tracker`; your support email; scopes `openid`, `email`, `profile` (no other scopes).
2. **Publishing status:** in **Testing** mode only the listed test users can sign in, so add each allowlisted email (`ALLOWED_EMAILS`) as a test user. Or click **Publish app**.
3. **Credentials → Create credentials → OAuth client ID:** application type **Web application**. Under **Authorised redirect URIs** add exactly:
   - `http://localhost:3000/auth/google/callback`
   - `https://wealth-track-nu.vercel.app/auth/google/callback`

   Any other origin (for example a preview deployment URL) needs its own redirect URI. No JavaScript origins are needed.
4. Copy the **client ID** and **client secret**, then set:
   - `api/.env` (local): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
   - `web/.env.local` (local): `GOOGLE_CLIENT_ID`. Leave `APP_ORIGIN` unset locally. Restart `npm run dev` after editing it.
   - Vercel API project: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, then redeploy.
   - Vercel web project: `GOOGLE_CLIENT_ID` (and `APP_ORIGIN`, see section 5), then redeploy.

The API needs the client secret; the web only needs the client ID. The API database must be at `0012` (migration adds `users.google_sub`; the Action does this on push).

## 6. Load MF master data

The MF scheme picker needs `mf_master` and `mf_nav_latest` filled. Run the import once; after that the daily cron keeps them current.

Either locally, from `api/` (use the production **direct** connection string):

```bash
DATABASE_URL='<production direct connection string>' .venv/bin/python -m app.jobs.amfi_import
```

Or trigger the cron endpoint once against the deployed API:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<api-project>.vercel.app/api/cron/amfi
```

The import takes about 15–20 s.

## 6b. Load the FD/RD bank and issuer master

The FD/RD bank picker needs `fd_issuer_master` filled (migration 0011 creates the table). Run the import once; after that the weekly cron keeps it current (Vercel `0 3 * * 1` UTC, Mondays 08:30 IST). It needs no new environment variables: it uses `CRON_SECRET` for the endpoint and public files (Razorpay on GitHub, the DICGC website). The NBFC/HFC list is a committed seed (`api/data/fd_issuers_nbfc_hfc.csv`).

Either locally, from `api/` (use the production **direct** connection string):

```bash
DATABASE_URL='<production direct connection string>' .venv/bin/python -m app.jobs.issuers_import
```

Or trigger the cron endpoint once against the deployed API:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<api-project>.vercel.app/api/cron/issuers
```

On macOS, a local run needs `SSL_CERT_FILE` set, as for the AMFI import (see Troubleshooting).

## Copy holdings dev → prod (one-off)

Copies one user's FD, RD, stock, bond and MF holdings between databases. Run from `api/` after the target user exists (sign-up) and the target masters are loaded (sections 6, 6b and the securities import). Connection strings come from the environment only and are never printed.

```bash
# dry run (writes nothing); SOURCE_DATABASE_URL defaults to DATABASE_URL in api/.env
TARGET_DATABASE_URL='<production direct connection string>' \
  .venv/bin/python -m app.jobs.copy_holdings --email you@example.com [--target-email other@example.com]
# then the same command with --apply (one transaction; rolls back on any error)
```

Master links are re-linked by ISIN (stocks, bonds), issuer code (FD/RD) and scheme code (MF); a holding with no match is copied with the link cleared and listed as "unmatched link". Rows already in the target (same business fields) are skipped, so a second run copies nothing.

## 7. Smoke test

1. Open the web URL → you are redirected to `/login`.
2. "Continue with Google" with an allowlisted account → Dashboard. Then add a passkey from the account menu → Passkeys (on the production domain only).
3. Add a holding → it appears on Portfolio and Dashboard.
4. Log out (sidebar footer) → back to `/login`.

The production database starts empty; your `dev` branch data stays in dev.

## Automatic migrations (GitHub Actions)

`.github/workflows/api-deploy.yml` runs `alembic upgrade head` against the Neon production branch, then triggers the API project's Vercel deploy hook. It runs on pushes to `main` that touch `api/**` (or the workflow file), and manually via **Actions → API migrate and deploy → Run workflow**. `api/vercel.json` sets `git.deploymentEnabled.main = false`, so Vercel no longer auto-deploys the API on push; the hook is the only production deploy path (preview deploys on other branches are unaffected). The web project still auto-deploys.

The deploy runs the API tests first: the `tests` job calls `.github/workflows/ci-api.yml` (SQLite tests, then the `pg` tests against a Postgres service with `REQUIRE_PG=1`). The migration and the deploy hook only run if the tests pass; there is no bypass. A change to `ci-api.yml` on `main` also triggers this workflow. To retry after a failure, fix it and re-run the failed jobs.

One-time setup (you):

1. Vercel → API project → **Settings → Git → Deploy Hooks** → create a hook for branch `main`; copy the URL.
2. GitHub repo → **Settings → Secrets and variables → Actions** → add:
   - `PROD_DATABASE_URL` = Neon production **direct** (non-pooled) connection string.
   - `VERCEL_API_DEPLOY_HOOK` = the hook URL from step 1.
   - `OWNER_EMAIL` (environment secret of `production`, see below) = your login email.
   (If you use an environment, add them as environment secrets of `production` instead.)
3. Optional: **Settings → Environments → New environment** named `production`, with required reviewers, so each migration waits for your approval.
4. Only if `deploymentEnabled` in `vercel.json` does not stop auto-deploys: Vercel API project → **Settings → Git → Ignored Build Step** → "Don't build anything" (or disconnect auto-deploy). Check afterwards that the deploy hook still produces a production deployment.

Write migrations backward compatible (expand, then contract): the web project deploys independently and the old API code keeps running until the new deploy lands.

Fallback: the manual `alembic upgrade head` in step 3 still works.

## Dev data refresh (GitHub Actions)

`.github/workflows/dev-data-refresh.yml` runs the market-data imports against the Neon **dev** branch, mirroring the production Vercel crons:

| Import | Schedule (IST) |
|---|---|
| Securities (stock and bond masters) | daily 19:30 |
| AMFI (MF master and NAVs) | daily 22:00 |
| FD/RD issuers | Mondays 08:30 |

One-time setup (you): GitHub repo → **Settings → Secrets and variables → Actions** → add `DEV_DATABASE_URL` = Neon dev branch **direct** (non-pooled) connection string.

Manual run: **Actions → Dev data refresh → Run workflow**, then choose the job (`all`, `securities`, `amfi` or `issuers`).

## Auth rollout (one-time)

Sign-in is by Google or a passkey; there are no passwords. Migration `0010` adds users, refresh tokens and login attempts, and `user_id` on every holdings table; `0034` adds passkeys. Do these steps in order:

1. **Set the secrets.** API project: `JWT_SECRET`, `ALLOWED_EMAILS` (your email), `WEB_BASE_URL` (for passkeys). GitHub `production` environment: `OWNER_EMAIL` (your email).
2. **Push to `main`.** The Action runs `alembic upgrade head` on prod (`0010` adds auth, `0011` the FD/RD issuer master, `0012` Google sign-in, `0034` passkeys). Existing holdings are assigned to the `OWNER_EMAIL` user, which is created with no Google id yet. The migration fails with a clear error if holdings exist and `OWNER_EMAIL` is unset.
3. **Sign in** on the web project with "Continue with Google" using your `OWNER_EMAIL` address. The owner's account is linked to that Google identity by email, and your existing holdings should appear.
4. **Add a passkey** from the account menu → Passkeys, on the production domain. Adding needs a sign-in within the last 10 minutes; if the dialog says so, sign out, sign in with Google and try again.
5. **Remove the old variables.** Web project: delete `APP_PASSWORD` and `SESSION_SECRET`, then redeploy.

## Day-to-day

- Every push to `main` redeploys the web project automatically. Pushes touching `api/` first run migrations, then deploy the API via the GitHub Actions workflow (see above).
- Lock an account: `cd api && DATABASE_URL='<production pooled connection string>' .venv/bin/python -m app.jobs.users deactivate --email <email>`. Sign-in and token refresh stop at once. `list` shows all users.
- End a user's sessions: the same with `revoke-sessions --email <email>` (their access tokens end within 15 minutes).
- Rotate the API key: update `API_KEY` in **both** projects, then redeploy both.
- Local development: `npm run dev` from the repo root. Sign-in is always required: Google sign-in with an `ALLOWED_EMAILS` address (section 5b), then a passkey from the account menu (it is bound to `http://localhost:3000`). Test accounts: `cd api && .venv/bin/python -m app.jobs.users create --email <name>@example.test` (no password; the allowlist is not checked here). See AGENTS.md "Run locally".

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Sign-in or refresh returns 500 | `JWT_SECRET` missing in the API project |
| Google sign-in says "Sign-ups are invite-only" | Email not in `ALLOWED_EMAILS` (API project) |
| "Google sign-in failed" with "This account isn't active." | The account is deactivated (`deactivate` CLI) |
| "Passkeys aren't available" (503) | `WEB_BASE_URL` missing in the API project, or the web is opened on a different domain than the one passkeys were made on |
| "Passkey sign-in failed" with a passkey you made | The passkey was made on another domain (passkeys are bound to `WEB_BASE_URL`), or it was removed |
| "Google sign-in isn't configured" | `GOOGLE_CLIENT_ID` missing in the web project, or `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` missing in the API project (section 5b) |
| Google shows `redirect_uri_mismatch` | The redirect URI in the Google client does not exactly match `<origin>/auth/google/callback` (section 5b) |
| "Google email not verified" | The Google account's email is not verified |
| Pages load but data shows "Upstream API unreachable" (502) | `API_URL` wrong or API project not deployed |
| Data requests return 401 after logging in | `API_KEY` differs between the two projects |
| API errors mentioning the database | `DATABASE_URL` wrong, not the pooled string, or migrations not run on production (step 3) |
| First request after a while is slow | Cold start of the serverless function; subsequent requests are fast |
| Local AMFI import fails with an SSL certificate error | uv's Python has no CA bundle on macOS; set `SSL_CERT_FILE` to certifi's bundle in the venv (`.venv/lib/python3.12/site-packages/certifi/cacert.pem`) and rerun the import. The system bundle `/etc/ssl/cert.pem` did not work |
