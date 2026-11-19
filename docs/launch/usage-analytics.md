# Usage analytics for the public launch

Written 2026-11-19. Research only; nothing in the repo was changed except this file. Prices were fetched 2026-11-19 from the vendors' own pages (URLs in section 4); anything marked (unverified) comes from search summaries or memory. Re-check before paying for anything.

Goal: learn which features are used, which are ignored, where people drop off and what breaks, in a finance app where amounts, names and notes are sensitive. Feeds the paywall decision in `docs/launch/STRATEGY.md` (heavy analytics are the planned paid tier).

## 1. Recommendation

- **Soft launch (v1): a first-party `usage_events` table in our own Neon Postgres, plus Sentry for errors.** Events are written by the FastAPI side (one hook for every API action) and by one small same-origin beacon route for the few UI-only events (page views, abandoned forms). No third party sees any usage data, nothing is blocked by ad-blockers, there is no cost, and the data is queryable with SQL against the same DB as holdings (counts only, never amounts).
- **Read it with 6-8 saved SQL queries** (section 6), run from a script or a Neon SQL editor. No dashboard product at v1.
- **Errors: Sentry free Developer plan** (5k errors/month, 1 user, 30-day lookback; replay and tracing off). Scrub request bodies and user data before send.
- **Uptime: a free external pinger** (e.g. UptimeRobot or Better Stack free tier, unverified limits) on `/` and an API health route. Vercel Speed Insights optional later for slow pages.
- **Later (v2), only if SQL becomes a chore: PostHog Cloud (EU region)**, 1M events/month free, with autocapture off, session replay off, cookieless/memory persistence, proxied through our own domain. Same event taxonomy, so migrating is a re-point, not a redesign.
- **Privacy posture:** pseudonymous id (random UUID per user, not the DB user id, not the email), a hard never-send list, a plain-words notice with an opt-out switch in the profile menu, 13-month retention of raw events then aggregate only, dev and probe accounts excluded at write time.
- **Never use session replay or autocapture here**: they record DOM text and clicks, which would capture balances and holding names.
- **Consent:** treat usage analytics as needing a notice plus an easy opt-out now, and a proper consent record by May 2027 (DPDP main duties). Ask a lawyer to confirm (section 5.4).

## 2. Questions analytics must answer

| # | Question | Event / metric |
|---|---|---|
| Q1 | Activation: signup to first holding | `signup_completed` then first `holding_created`; metric = share of signups with a holding within 24 h and 7 days; median time to first holding |
| Q2 | Which asset types are added | `holding_created` by `asset_type`; also `holding_edited`, `holding_deleted`, `holding_restored` |
| Q3 | Add flow abandonment | `add_flow_started` (type, tab) vs `holding_created`; `add_flow_abandoned` (type, last step, count of validation errors only) via beacon on page leave |
| Q4 | CAS import success rate | `cas_preview` (outcome ok/unreadable/wrong_password/unsupported, fund count bucket), `cas_commit` (outcome, rows bucket). Funnel upload to preview ok to commit |
| Q5 | Feature use beyond adding | `sip_created`, `sip_action` (pause/resume/skip/stop), `holding_sold`, `holding_settled`, `exit_undone`, `mf_buy_more`, `value_updated` (the update-value dialog), `search_used` (result clicked: kind only) |
| Q6 | Analytics usage per tab | `page_viewed` with `route_group` (dashboard, portfolio_grid, holding_detail, analytics_overview, analytics_performance, analytics_interest, analytics_gains, deleted, add). Note capital gains tab includes the "if you sold today" cards |
| Q7 | Retention W1 / W4 | `session_started` (one per user per day, server side on first authenticated API call of the day); W1 = active in days 7-13 after signup, W4 = days 28-34 |
| Q8 | Which features do early adopters use most (paywall candidates) | Distinct users and event counts per feature in the last 30 days, split by `cohort` (early adopter via `grandfathered_at`, later). Rank features by weekly active users and by repeat use (users with 3+ uses in 30 days) |
| Q9 | Errors and slow pages | Sentry issues (frontend and API); API `api_error` events (route template, status, no body); Speed Insights or `web-vitals` LCP/INP buckets per route group |
| Q10 | What breaks in validation | `validation_failed` (asset_type, field name, message code). Field names yes, values never |
| Q11 | Sign-in method mix | `signup_completed` and `login_succeeded` with `method` google/password |
| Q12 | Churn signal | `account_deleted` (if/when offered), `analytics_opt_out` count (plain counter, not per user) |

## 3. Event taxonomy

Naming: `snake_case`, past tense, one noun. All events carry the common fields below; per-event properties are listed from a closed allowlist enforced in code (an unknown key is dropped, in dev it throws).

**Common fields (every event):** `event`, `ts` (UTC), `pid` (pseudonymous id), `cohort` (`early` | `public`), `app_version` (git sha short), `env` (production only is stored), `source` (`server` | `client`).

| Event | Side | Fired when | Allowed properties | Forbidden |
|---|---|---|---|---|
| `signup_completed` | server | account created | `method` | email, name |
| `login_succeeded` | server | login ok | `method` | email, failure reasons tied to an address |
| `session_started` | server | first authenticated call of the day | none | IP, UA string |
| `page_viewed` | client beacon | route change | `route_group`, `asset_type` (portfolio pages only), `view` (e.g. `sips`, `closed`), `viewport` (mobile/desktop) | full URL, holding id, query string, search text |
| `add_flow_started` | client | add form opened | `asset_type`, `tab` (cas/manual/sip) | prefill content |
| `add_flow_abandoned` | client beacon | leave add page with no save | `asset_type`, `step`, `seconds_bucket`, `error_count` | any field value or field text |
| `holding_created` | server | POST asset ok | `asset_type`, `paid_from` (bool), `via` (manual/cas/reinvest/sip), `duplicate_confirmed` (bool) | amount, name, notes, ids |
| `holding_edited` / `holding_deleted` / `holding_restored` | server | API ok | `asset_type`, (edit) `field_count` | changed values, field values |
| `value_updated` | server | update-value ok | `asset_type`, `stale_before` (bool) | balance, date value |
| `validation_failed` | server | 422 on create/edit | `asset_type`, `field`, `code` | submitted value |
| `cas_preview` | server | preview done | `outcome`, `funds_bucket` (0, 1-5, 6-20, 20+), `duration_bucket` | filename, password, fund names, folio |
| `cas_commit` | server | commit done | `outcome`, `rows_bucket`, `mode` (update/new) | scheme codes, amounts |
| `sip_created` / `sip_action` | server | API ok | `action`, `linked_to_holding` (bool) | amounts, fund, dates |
| `holding_sold` / `holding_settled` / `exit_undone` | server | API ok | `asset_type`, `kind`, `destination` (cash/none), `partial` (bool) | proceeds, cost, gain |
| `mf_buy_more` | server | API ok | `undo` (bool) | amount, NAV, units |
| `search_used` | client | a result is chosen | `result_kind` (holding/page/action), `asset_type` | the query text, result title |
| `analytics_control_used` | client | tab/period/FY/slab changed | `tab`, `control` | chosen figures |
| `api_error` | server | 5xx or unexpected 4xx | `route_template`, `status`, `error_code` | body, params, stack with data |
| `web_vital` | client beacon | per page load, sampled 20% | `route_group`, `metric`, `bucket` | URL |
| `analytics_opt_out` | server | user toggles off | none (and the user's events stop at once) | n/a |

### Hard rules: never sent, never stored in usage events

1. No amounts, balances, units, prices, rates, gains, tax figures, percentages derived from holdings. Use only counts, booleans and coarse buckets of counts or time.
2. No holding names, issuer, bank, fund, scheme, ISIN, symbol, account numbers, folio, notes, categories (the free-text Other category included).
3. No free text of any kind (search queries, names, notes, form fields). Field names are allowed, values are not.
4. No email, full name, phone, Google `sub`, tokens, cookies, passwords, CAS file name or password.
5. No raw IP and no user-agent string in the table. Derive only `viewport`. Region/country is not needed; do not add it.
6. No database ids of holdings or users. `pid` is a separate random UUID stored on the user row (migration later), so a leaked events table cannot be joined to accounts without the users table.
7. No full URLs or query strings. Use route templates (`/portfolio/[type]/[id]` never the id).
8. No session replay, no heatmaps, no autocapture, no DOM text capture, no error payloads with request bodies.
9. No sale of data, no ad pixels, no Google Analytics, no cross-site tracking.
10. Rule 3 of AGENTS.md applies: nothing UI-authored for API outcomes; analytics never changes toast text.

## 4. Tool comparison

Volume assumption for cost: about 200 events per active user per month (page views, adds, small actions), so 100 users ~ 20k events, 1,000 ~ 200k, 10,000 ~ 2M. Treat as a guess (unverified).

| Tool | Free tier / price (fetched 2026-11-19) | Cost at 100 / 1k / 10k users | Cookies, consent | Replay | Ad-block | Server vs client | Region / India | Self-host | Next 16 effort | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| **Own table in Neon** | Free (small storage on Neon plan) | $0 / $0 / likely $0 (2M rows/month is fine with monthly rollups; check Neon storage) | No cookies; first-party | None | Immune (first-party) | Both | Wherever Neon is (us-east today) | Already ours | Low: one API helper + one route | **v1 pick**; SQL only, no funnels UI |
| **PostHog Cloud** [pricing.md](https://posthog.com/pricing.md): 1M events free, 1M-2M at $0.00005 each; replay 5k free, then $0.005 each; error tracking 100k exceptions free; surveys 1.5k free | free / free / ~$50 | Cookieless modes and opt-out APIs ([docs](https://posthog.com/docs/privacy/data-collection)); can run with no storage | Yes, but we would turn it off | Mostly blocked unless reverse-proxied via our domain | Both | US or EU cloud, no India region (unverified) | Self-host exists (open source, heavy, not worth it) | Medium: JS SDK plus proxy rewrite | **v2 pick** if funnels, retention charts wanted |
| **Plausible** [plausible.io](https://plausible.io/#pricing): Starter $9/mo up to 10k pageviews; Growth $14, Business $19 (higher tiers priced by slider) | $9 / ~$19-29 (unverified) / ~$69+ (unverified) | Cookieless, no banner claimed | None | Blocked by many lists unless proxied | Client mostly; events API server-side | EU hosted | Community Edition self-host | Easy | Page and goal stats only; weak funnels and no per-user retention. Good marketing-site tool, not enough here |
| **Umami** [umami.is/pricing](https://umami.is/pricing): free 100k events/mo, 1 site, 6-month retention; Pro $20/mo for 1M events | $0 / $0 (at 200k pay Pro $20) / $20 + $0.00003 per extra event (~$50) | Cookieless | None | Often blocked unless proxied | Both | Cloud US/EU (unverified); self-host MIT | Easy (Docker + Postgres) | Possible v1 alternative: nice and light, funnels and retention exist; but another DB to run |
| **Vercel Web Analytics + Speed Insights** [docs](https://vercel.com/docs/analytics/limits-and-pricing): Hobby 50k events/mo, no custom events; Pro $0.03 per 1K events, custom events included but only 2 properties each; Plus add-on $10/mo | Hobby cap / needs Pro / Pro cost + per-event | Cookieless | None | Rarely blocked (first-party path) | Client mostly | Vercel | n/a | Trivial | Fine for page views and web vitals; too thin for feature questions. Hobby plan also forbids commercial use (unverified), check your plan |
| **Google Analytics 4** | Free (unverified detail) | $0 | Cookies, needs consent banner, sends data to Google | No | Blocked often | Both (Measurement Protocol) | Google global | n/a | Easy | **Avoid**: ads-oriented, consent burden, poor fit for financial data |
| **Mixpanel** [pricing](https://mixpanel.com/pricing/): free 1M events/mo; Growth from $0 with metered events (about $100-140/mo at 1.5M) | $0 / $0 / ~$100+ | Cookie or localStorage; consent needed | Replay exists | Blocked unless proxied | Both | US or EU, set at project creation; no India | No | Medium | Strong product, but costs jump; PostHog is cheaper |
| **Amplitude** [pricing](https://amplitude.com/pricing): free 2M events/mo, 10k replays, 1 year data; paid usage-based, no public rates | $0 / $0 / $0 (2M edge) | Cookie/storage; consent needed | Yes | Blocked unless proxied | Both | EU option on all plans | No | Medium | Good free tier; heavier SDK. Fallback to PostHog |
| **June** [june.so](https://june.so/pricing) | No free tier; says it fits companies with $1M+ ARR; announced joining Amplitude Aug 2025 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | **Skip** |
| **Simple Analytics** [pricing](https://www.simpleanalytics.com/pricing): Free (1 site, 1 month history); Self-serve $20/mo (100k to 2.5M pageviews slider) | $0 / $20 / $20+ | Cookieless | None | Often blocked | Mostly client | EU hosted (unverified) | No | Easy | Pageview tool; no funnels/retention. Skip |
| **Sentry** (companion) [pricing](https://sentry.io/pricing/): Developer free: 5k errors, 50 replays, 5M spans, 1 user, 30-day lookback; Team $29/mo ($26 annual) | $0 / $0 / likely Team $29 (errors may exceed 5k) | Cookie-free by default | Turn replay off (it records DOM) | May be blocked: use a tunnel route | Both (Next + Python SDK) | Region choice stated as available on all plans; India unverified | Self-host heavy | Medium: wizard for Next, `sentry-sdk[fastapi]` | **Use** with `send_default_pii=False` and a `before_send` scrubber |
| **Uptime** | UptimeRobot / Better Stack free tiers (limits unverified) | $0 | n/a | n/a | n/a | n/a | n/a | n/a | Trivial | **Use** (2 checks: web `/`, API health) |

## 5. Implementation sketch (no code)

### 5.1 Where hooks go

- **API (`api/`)**: a small `app/services/usage.py` with one function `record(event, user, **props)` that checks allowlist, opt-out flag, excluded-account flag and environment, then inserts a row. Called from the routers/services that already own each action: `routers/assets.py` (create, edit, delete, restore, update-value), `cas_import.py`, `sips.py`, `exits.py`, `buys.py`, `auth.py` (signup, login). Must be fire-and-forget: wrapped in try/except and run after the main commit so analytics can never fail or slow a money action (same spirit as `post_due_safely`). Exceptions are not allowed to touch the unit of work, so write with its own short session.
- **API error hook**: extend the existing error handlers in `app/main.py` to emit `api_error` for 5xx with route template and status only.
- **API route** `POST /api/usage/beacon`: accepts a batch of client events (page_viewed, add_flow_*, search_used, analytics_control_used, web_vital), validates against the same allowlist, returns 204. Authenticated; unauthenticated visitors (landing page) get no events at v1.
- **Web**: one `web/lib/usage.ts` client helper that queues events and flushes with `navigator.sendBeacon` to the same-origin `/api/usage/beacon` (already proxied by `app/api/[...path]/route.ts`; `proxy.ts` already 401s without the refresh cookie, which gives us the "logged in only" rule for free). A tiny client component in the `(app)` layout (inside `<Suspense>` as the layout already is, because it uses `usePathname`) fires `page_viewed`. Add-form abandonment is a `pagehide`/`visibilitychange` flush from `components/forms/` shell, which already knows if the form saved.
- **Opt-out UI**: a row in `components/user-menu.tsx` ("Usage analytics: On / Off") calling a new `PATCH /api/me` field. Wording note: the switch label, its helper text and the confirmation toast are static UI labels/loading states, but any outcome toast ("Saved", "Couldn't save") must come from the API `message` + `description` (AGENTS rule 2). Show a one-screen notice at signup in plain words ("We count which features are used, never your amounts or names. You can turn this off any time in your profile menu") and link it from the footer. Pending states on the switch per the standing preference.
- **Sentry**: `@sentry/nextjs` in the web app with a tunnel route, replay disabled, `sendDefaultPii` false, `beforeSend` that strips request bodies, URLs to templates, and breadcrumbs of input values; `sentry-sdk` with the FastAPI integration in `api/app/main.py`, same scrubbing. Tag `environment` and set `pid` as the only user id.
- **Migration** `0034` (next in line): `usage_events` table (`id`, `ts`, `pid`, `event`, `props` JSONB, `cohort`, `source`, `app_version`), index on `(event, ts)` and `(pid, ts)`; `users.usage_pid` (UUID, unique, default random), `users.usage_opt_out` (bool, default false), `users.usage_excluded` (bool, default false). A nightly job rolls events older than 13 months into daily counts and deletes the rows (add to the existing scheduled imports/`cron.py`).

### 5.2 Env vars

| Where | Var | Notes |
|---|---|---|
| api | `USAGE_ENV` | `production` records; anything else (local, preview, test) drops events |
| api | `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | unset locally |
| web | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` (build only) | token is a secret, user sets it |
| web | `NEXT_PUBLIC_USAGE_ENABLED` | optional kill switch for the beacon |
| v2 | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | only if PostHog is added |

### 5.3 Excluding dev, probe and owner accounts

- Layer 1, environment: nothing is recorded unless `USAGE_ENV=production`. Local dev (ports 3000/8000 and spare ports) and CI therefore write nothing, and local dev points at the Neon dev branch anyway, which must not share the production events table.
- Layer 2, account flag: `users.usage_excluded` true for the owner, the persistent probe account (`probe-ui3@example.test`) and any `@example.test` / `example.com` address; set at signup by rule and by a CLI flag in `app.jobs.users`. Excluded accounts' events are dropped at `record()`, and the flag also stops Sentry events from them (scope tag, `before_send`).
- Layer 3: every query in section 6 also filters `cohort` and joins nothing to the users table except through `pid`.
- Early adopters (before the cutoff) get `cohort='early'` set from `grandfathered_at`, so Q8 can compare them.

### 5.4 DPDP Act 2023 and what it implies

- The DPDP Rules were notified mid-November 2025 with a phased start; the main consent-notice and fiduciary duties apply about 18 months later, around May 2027 (several summaries agree, sources differ on exact dates, see [Legal500](https://www.legal500.com/developments/?p=53484) and [YourStory](https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months)). The old SPDI Rules stay in force meanwhile. This is a summary, not legal advice; the owner should get the CA/lawyer who checks the "insights not advice" wording to check this too.
- Usage events keyed by a random id are still personal data if linkable to the user, so treat them as personal data: purpose limited to improving the product, minimal fields, a notice stating purpose, an easy withdrawal (the opt-out switch), erasure with the account (delete rows by `pid` on account deletion, and when a user opts out also delete their past events), and a retention limit (13 months raw).
- **Banner or not:** with first-party, cookieless, no third-party sharing there is no cookie-style banner need under DPDP as such, but analytics is not obviously a "legitimate use" under the Act, so the safe design is: a plain notice shown once at signup with a visible opt-out, plus a clean consent record (timestamp and notice version) before the May 2027 deadline. If PostHog or any processor is added in v2, name it in the notice, prefer EU region, and sign its data processing terms.
- Data residency: DPDP restricts transfers only to countries the government blacklists (none known yet; unverified), so US/EU processors are legally workable, but keeping v1 first-party avoids the question.
- Anonymise: no IPs, no UA strings, no geo; buckets for durations and counts; keep rare combinations out of dashboards (do not show cohorts smaller than 5 users).
- The existing privacy stance (no amounts or names leave the system) is exactly the never-send list above; put the list in the public privacy page.

### 5.5 Tests needed (rule 9 style: they run before commit)

- Unit: the allowlist rejects unknown keys; a property-based test that no value in any emitted event matches amounts, emails or free-text patterns from random holdings.
- API: each action router emits exactly the expected event; analytics failure (DB down for the events insert) never changes the money action result or status code; opt-out and excluded accounts write nothing; `USAGE_ENV` other than production writes nothing; beacon rejects unknown events and oversized batches; account deletion and opt-out remove rows.
- Web (vitest): `usage.ts` strips unknown fields, never includes the pathname with ids, flushes on pagehide; add-flow abandonment is not fired after a successful save.
- Contract: OpenAPI snapshot refresh for the new routes (`api/tests/contract`).
- Sentry scrubber test: a sample event with a request body and a URL with an id comes out clean.

## 6. Phased plan

### v1 minimal (about 2-3 builder tasks)

| # | Task | Goal | Files (indicative) | Acceptance | Depends |
|---|---|---|---|---|---|
| 1 | Event store and server events | `usage_events` + user columns, `record()`, hooks in routers, retention job | `api/alembic/versions/0034_*.py`, `api/app/models/usage_event.py`, `api/app/services/usage.py`, routers listed above, `api/app/routers/cron.py` | pytest suite from 5.5 (API part) passes; migration up/down; no money-action test changes | none |
| 2 | Beacon, client events, opt-out | `/api/usage/beacon`, `web/lib/usage.ts`, page view component, add-flow events, profile switch, signup notice | `api/app/routers/usage.py`, `web/lib/usage.ts`, `web/app/(app)/layout.tsx`, `web/components/forms/*`, `web/components/user-menu.tsx`, signup page | vitest passes; browser check: events appear for a production-flagged test run, none for an excluded account and none when opted out | 1 |
| 3 | Sentry + uptime | web and API error reporting with scrubbers, two uptime checks | `web/instrumentation*.ts`, `web/next.config.ts`, `api/app/main.py`, `api/requirements.txt` | forced test error reaches Sentry with no body or ids; scrubber test passes | none (parallel with 1) |
| 4 | Weekly SQL pack | saved queries file in `docs/launch/` or `api/scripts/usage_report.sql` (SELECT only) | `api/scripts/usage_report.sql` | runs against a seeded test DB and returns sane rows | 1 |

### v2 (after 4-8 weeks of data)

- Decide: stay with SQL, or add PostHog Cloud EU (cookieless, autocapture off, replay off, reverse proxy) for funnels and retention UI, mirroring the same taxonomy server-side from `record()`.
- A tiny owner-only `/admin/usage` page if SQL is a chore (only aggregates).
- Feature flags for the paywall experiment (PostHog or a simple DB flag) and `paywall_wall_seen` / `upgrade_clicked` events when the paywall exists.
- Consent record (version + timestamp) before May 2027; privacy page; data export and erasure for events.
- Speed Insights or sampled `web_vital` for slow pages.

### Dashboard to read weekly (7 charts or tables)

1. New signups per week, split by method; and signup to first holding within 24 h / 7 days (activation funnel).
2. Holdings created per asset type per week (bar), plus share of users with each type.
3. Add-flow funnel by asset type: started, validation failed, saved, abandoned.
4. CAS import funnel: upload, preview ok, commit ok; failure outcomes ranked.
5. Feature adoption table: weekly active users and repeat users (3+ uses in 30 days) for SIPs, sell/settle, buy more, update value, search, each analytics tab. Mark early adopters vs public cohorts. This table is the paywall input.
6. Weekly retention: W1 and W4 cohort grid.
7. Errors: top Sentry issues, `api_error` by route template, validation failures by field.

## 7. Open questions for the owner

1. Is a signup notice with an opt-out acceptable, or do you want opt-in (default off) from day one? Opt-in is simplest legally but cuts the data a lot.
2. Do you accept first-party SQL at v1 (more work to read, no vendor), or prefer PostHog Cloud from day one for faster dashboards? Which region (EU vs US) if PostHog?
3. Should the public landing page (visitors before signup) be measured at all? It needs a cookieless tool such as Plausible/Umami, and a decision on whether the social-media launch needs attribution (UTM).
4. Who may read the data (only you, or the flatmate who runs social media)? Aggregates only for others?
5. Raw-event retention: 13 months fine? Account deletion: delete events too (recommended)?
6. Is a Vercel Pro plan planned? That changes the Web Analytics and Speed Insights options, and Hobby may not allow commercial use (unverified).
7. Is the cutoff date and the paid-feature list from STRATEGY.md still open? The adoption table in section 6 gives data, but you must decide the rule for what counts as "heavy analytics".
8. Do you want a lawyer's check on the notice wording and DPDP position before launch, together with the "insights not advice" review?

## Sources (fetched 2026-11-19)

- PostHog pricing: https://posthog.com/pricing.md ; privacy controls: https://posthog.com/docs/privacy/data-collection
- Plausible: https://plausible.io/#pricing
- Umami: https://umami.is/pricing
- Vercel Web Analytics: https://vercel.com/docs/analytics/limits-and-pricing
- Mixpanel: https://mixpanel.com/pricing/
- Amplitude: https://amplitude.com/pricing
- Simple Analytics: https://www.simpleanalytics.com/pricing
- June: https://june.so/pricing
- Sentry: https://sentry.io/pricing/
- DPDP Rules timeline (secondary sources): https://www.legal500.com/developments/?p=53484 , https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months
- Not fetched (figures unverified): Google Analytics 4, UptimeRobot, Better Stack, Neon storage limits, PostHog India region.
