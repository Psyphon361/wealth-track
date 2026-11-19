# Vercel and Neon limits, capacity and cost for launch

Fetched 2026-11-19 from official pages (URLs per row). Figures I could not confirm are marked "unverified". Capacity numbers are my estimates from the schema and SPEC, not measurements. Verify against the real Neon dashboard before relying on them. INR at roughly 88 per USD (assumption).

## 1. Verdict

- **Vercel Hobby cannot be used for a company-run public product.** Vercel's terms say the Hobby plan is for personal or non-commercial use only. A registered company serving the public, even free at first, is outside that. **Vercel Pro ($20 per seat per month) is required before the public launch.** It is the first forced upgrade. A private soft launch among friends is the only defensible Hobby use.
- Hobby also cannot connect a project to a GitHub repository owned by a Git organization. If the repo moves to a company org, Pro (or a Team) is needed anyway.
- **Neon Free can carry a soft launch but not a public launch.** Three limits bind: 100 CU-hours of compute per month, 1 GB of storage per project (writes fail at the cap), and only a 6-hour restore window (no real backups). Neon Launch (usage-based, no minimum) fixes all three: 7-day restore, no storage cap, always-on option.
- Function limits fit us. Hobby already allows 300 s and 2 GB, which matches our `maxDuration: 300`. The 4.5 MB request body limit is close to our own 4 MB CAS cap, so large CAS PDFs are a real risk on every plan.
- Cron: our 6 daily/weekly crons are legal on Hobby (once per day max, but timing can drift up to an hour) and on Pro (per-minute precision). Cron is not the reason to upgrade; commercial terms are.
- India latency: Vercel has a Mumbai function region (bom1), but **Neon has no Mumbai region** (nearest: Singapore). Moving only the API to bom1 would add a cross-region hop per query and make things worse. If latency matters, move API and DB together to Singapore. Not needed for launch.
- Realistic cost: about $20 to $45 per month for soft/public launch (100 users), about $60 to $130 per month at 1,000 users, about $200 to $400 at 10,000 (estimates, section 3).

## 2. Limits table

| Limit | Free / Hobby | Paid (Pro / Neon Launch) | Our usage today / estimate | Risk | Source (fetched 2026-11-19) |
|---|---|---|---|---|---|
| Vercel commercial use | Personal or non-commercial only | Pro allowed | Company-run public product | **Blocker on Hobby** | vercel.com/legal/terms (Hobby plan section) |
| Vercel Hobby with org-owned repo | Not supported (use a Team) | Pro team OK | Repo is under a personal account today | Medium if repo moves to a company org | vercel.com/docs/limits |
| Vercel Pro price | n/a | $20 per developer seat per month, includes $20 usage credit; viewer seats free | 1 seat | Low | vercel.com/pricing, docs/plans/hobby |
| Function max duration | 300 s (default and max) | 300 s default, 800 s max, 1800 s beta | `maxDuration` 300 on API | Medium: heaviest imports (securities, NSDL, issuers) have no measured duration in the repo | vercel.com/docs/functions/configuring-functions/duration |
| Function memory / CPU | 2 GB / 1 vCPU | up to 4 GB / 2 vCPU | CAS parse and imports in memory | Low to medium | vercel.com/docs/functions/limitations |
| Request/response body | 4.5 MB | 4.5 MB (same) | CAS cap is 4 MB (`cas_import.py`); the upload crosses the web proxy and then the API, each a function | **Medium**: multi-year detailed CAS PDFs can exceed 4 MB; users get a 413 | vercel.com/docs/functions/limitations |
| Function bundle size | 250 MB, Python 500 MB | same | API bundle includes `api/data` (about 5 MB CSVs), excludes venv and tests | Low | vercel.com/docs/functions/limitations |
| Cron jobs per project | 100 | 100 | 6 | Low | vercel.com/docs/cron-jobs/usage-and-pricing |
| Cron frequency / precision | Once per day max; fires anywhere in the scheduled hour (up to 59 min late) | Per minute, per-minute precision | Daily, plus weekly issuers | Low. Note the 4 daily market imports have time dependencies (securities 14:00, gold 13:00, AMFI 16:30, NPS 16:45 UTC); Hobby drift could reorder them | same |
| Cron runs as a function | Same duration/usage limits apply | same | See duration row | Medium | same |
| Fast Data Transfer | 100 GB per month | 1 TB per month then from $0.15/GB | Small JSON plus a static site | Low | vercel.com/pricing, docs/plans/hobby |
| Function invocations | 1,000,000 per month | then $0.60 per million | See section 3 | Low to medium: each page load makes several API calls through the proxy, so 2 function hops each | docs/plans/hobby, fair-use-guidelines |
| Active CPU / provisioned memory | 4 CPU-hours, 360 GB-hours per month | from $0.128/h and $0.0106 per GB-h (iad1 low end; other regions up to $0.221 and $0.0183) | See section 3 | Medium on Hobby at a few hundred users | docs/plans/hobby, docs/pricing/regional-pricing |
| CDN requests | 1,000,000 per month | then about $2 per million | Static assets and API calls | Low | docs/plans/hobby |
| Deployments per day | 100 | 6,000 | Few | Low | docs/plans/hobby |
| Runtime logs retention | 1 hour | 1 day | Hard to debug a cron failure on Hobby | Medium | docs/plans/hobby |
| Neon compute | 100 CU-hours per project per month; max 2 CU; scale to zero after 5 min, cannot be turned off | Launch $0.106 per CU-hour, up to 16 CU; autosuspend can be disabled. Scale $0.222 per CU-hour | Daily imports plus user sessions keep it awake | **High on Free** at public traffic | neon.com/pricing, neon.com/docs/introduction/plans |
| Neon storage | 1 GB per project, 20 GB per account | $0.35 per GB-month, no cap | Estimated 0.5 to 1.5 GB at soft launch (mostly shared tables), see section 3 | **High on Free** | same |
| Neon restore / history | 6 hours (up to 1 GB of changes) | Launch up to 7 days, Scale up to 30 days; $0.20 per GB-month for history | None meaningful on Free | **High**: no real backup on Free | same |
| Neon egress | 5 GB per project per month | 500 GB then $0.10 per GB | DB to API (Vercel) responses | Low to medium | same |
| Neon branches | 10 | 10 on Launch, 25 on Scale; extra $1.50 per branch-month | `production` and `dev` | Low | same |
| Neon connections | PgBouncer accepts up to 10,000 client connections. Direct `max_connections` is 112 at 0.25 CU, 225 at 0.5 CU, 450 at 1 CU. Pool size is 90 percent of that per user per database | Same | Our pool: 5 plus 3 overflow per Vercel instance. Many instances times 8 is fine through the pooler | Low via pooled URL. Migrations must use the direct URL (already done in CI) | neon.com/docs/connect/connection-pooling |
| Neon on exceeding Free | Compute suspended until next period or upgrade (connections fail with 53000); storage cap blocks writes (reads still work); data kept | Upgrade lifts it immediately | | An outage, not data loss | neon.com/pricing |
| Neon regions | AWS: us-east-1, us-east-2, us-west-2, eu-central-1, eu-west-2, ap-southeast-1 (Singapore), ap-southeast-2, sa-east-1. **No Mumbai** | same | We are on us-east | Latency, see section 4 | neon.com/docs/introduction/regions |
| Vercel regions | Single region by default (iad1), changeable; bom1 (Mumbai) and sin1 (Singapore) exist | Pro can set multiple regions | Pinned iad1 | n/a | vercel.com/docs/regions |
| GitHub Actions minutes | Private repos on Free plan: $12 per month of compute, about 2,000 Linux minutes (their rate $0.006 per minute; the minute count is a calculation, not stated) | Public repos free | `dev-data-refresh` has 6 scheduled jobs against the dev branch, CI on pushes, nightly invariants. Whether the repo is private is not stated in the repo | Low to medium if private | docs.github.com billing for Actions |
| Scheduled workflow auto-disable after 60 days of repo inactivity (public repos) | unverified (not fetched) | | | Low | not fetched |

## 3. Capacity estimates

Assumptions are stated; treat as order of magnitude.

### 3.1 Storage

Per user (rows plus indexes, Postgres overhead included):

- Holdings: tens to a few hundred rows at about 250 to 400 bytes with indexes, so 30 to 100 KB.
- `mf_transactions` (CAS imports and SIP instalments): the biggest per-user table. A heavy user with 20 funds, 10 years of SIPs, is about 2,500 rows at about 150 bytes with indexes, so 0.4 MB. A typical user is under 0.1 MB.
- `holding_exits`, `holding_fundings`, `mf_sips`, `refresh_tokens`, `login_attempts`: small, under 50 KB.
- **Estimate: about 0.1 MB typical, up to 0.6 MB heavy per user.** Thus 1,000 users is roughly 100 to 600 MB; 10,000 users 1 to 6 GB.

Shared tables:

- `mf_master`: about 14,400 schemes (SPEC); about 15 to 20 MB with the trigram index.
- `bond_master`: about 29,700 NSDL rows in the committed CSV plus NSE/SGB rows; wide table with a trigram index, about 40 to 70 MB.
- `stock_master` (a few thousand rows, trigram), `nps_master`, `fd_issuer_master`, `stock_price_latest`, `mf_nav_latest`, `gold_rate_*`: together under 30 MB.
- `stock_price_history`: one close per held stock per day plus a 12-month backfill. Under 25 MB for a few thousand held stocks.
- **`mf_nav_history`: the main growth risk.** It stores up to 10 years (about 2,500 rows) for each scheme any user holds, about 80 bytes per row with the key, so about 0.2 MB per scheme. If users collectively hold 3,000 distinct schemes that is about 0.6 GB; all 14,400 schemes would be about 2.9 GB. This grows with the variety of funds held, not with user count, and then flattens.
- Shared total estimate: about 150 MB plus NAV history (0.1 to 1 GB at soft launch). **That alone can approach the 1 GB Free cap.** Check actual sizes with `pg_total_relation_size` before launch.

Users fitting in Neon Free (1 GB): after shared tables of about 0.3 to 0.8 GB, about 200 to 700 MB remains, so on the order of 500 to 3,000 typical users, but the cap is shared with NAV history growth, so plan on being forced to upgrade near launch regardless.

### 3.2 Compute (Neon CU-hours)

Free gives 100 CU-hours per month. A 0.25 CU compute running all month is about 182 CU-hours (730 h times 0.25; the Free minimum size is unverified).

- Daily imports: 6 crons plus nightly invariants against dev. Each wake keeps the compute up for the work plus the 5-minute idle timeout. Assume 60 to 90 minutes awake per day at 0.25 to 1 CU: about 8 to 40 CU-hours per month.
- User traffic: each session keeps the compute up for its length plus 5 minutes. Indian users cluster in the evenings and mornings. With about 100 active users spread across the day, the compute is likely awake 10 to 14 hours per day.
  - At 0.25 CU: 10 to 14 h times 30 times 0.25 = 75 to 105 CU-hours. Together with imports, **Free is likely exceeded at around 50 to 100 regular daily users**, and the database goes down (connections fail) until the next period.
- Launch plan: always-on 0.25 CU costs about 182 times $0.106 = about $19 per month. A compute that scales between 0.25 and 1 CU, awake 12 h per day at an average 0.5 CU costs about $19 as well. Imports at 1 CU for an hour a day add about $3.
- Autosuspend cold starts add a short delay for the first request after idle (not measured; unverified duration).

### 3.3 Vercel usage

- Per dashboard load: about 3 to 6 API calls (portfolio, dashboard, net worth history, search index, me), each through the web proxy and then the API, so 6 to 12 function invocations. Assume 20 sessions per user per month, 8 calls: about 320 invocations per user per month.
- 100 users: about 32k invocations; 1,000: about 320k; 10,000: about 3.2M (over Hobby's 1M, $0.60 per million beyond Pro's credit is trivial).
- Active CPU: assume 100 ms per call: 10,000 users is about 3.2M times 0.1 s = about 89 CPU-hours (the Hobby cap is 4; Pro cost about $11 at $0.128/h). At 1,000 users about 9 CPU-hours, so Hobby's 4-hour allowance would already be exceeded around 450 users.
- Imports and cron: 6 jobs, a few minutes of CPU each per day, about 5 to 15 CPU-hours per month. That alone can use most of Hobby's 4 CPU-hours. Unverified because durations are not measured; check the Vercel usage page.
- Provisioned memory (2 GB default): small compared to the Pro credit at these volumes.

### 3.4 Plan and monthly cost by user count

| Active users | Vercel | Neon | Other | Approx. total USD / month | Approx. INR / month |
|---|---|---|---|---|---|
| 100 (public free, soft launch) | Pro $20 (credit covers usage) | Launch about $20 to $25 (0.25 to 0.5 CU, under 2 GB) | Domain, error monitoring free tiers | $40 to $50 | 3,500 to 4,500 |
| 1,000 | Pro $20 to $40 (seats plus small overage) | Launch about $40 to $90 (average 0.5 to 1 CU, 1 to 3 GB, 7-day history) | Backup storage a few $ | $60 to $135 | 5,300 to 12,000 |
| 10,000 | Pro $40 to $120 | Launch or Scale about $120 to $300 (average 1 to 2 CU always on, 5 to 10 GB, 30-day history on Scale) | Monitoring, backups, email | $200 to $450 | 17,500 to 40,000 |

If the first deploy is a pure friends-and-family soft launch with no public sign-up: Hobby plus Neon Free works for roughly 10 to 30 users, but stay aware of the terms issue above and the Neon 6-hour restore window.

## 4. Recommended hosting by stage

### Stage A: soft launch (invite-only, under about 30 users, not public)
- Vercel Hobby is tolerable only if it is clearly personal/non-commercial testing. Best to start the Pro trial anyway so that the account is under a Team.
- Neon Free, plus a **nightly `pg_dump` to cheap object storage** (Free only has a 6-hour restore window). Keep the existing GitHub nightly invariant check.
- Watch: Neon CU-hours and storage, Vercel usage page (Active CPU, invocations), cron failures, 413 errors on CAS upload.

### Stage B: public, free tier of the product
- Move to **Vercel Pro (company team) and Neon Launch** before publishing the link. Create the Vercel Team under the company so billing and the commercial-use terms are consistent.
- Keep one region, iad1 (API and DB together), until latency complaints justify moving.
- Set a Vercel spend limit and Neon usage alerts (Pro supports spend management).

### Stage C: paid tier / growth (1,000+ users)
- Neon Launch to Scale if 30-day history or more compute is needed; consider a larger fixed minimum compute to avoid cold starts.
- Consider moving to Singapore for both API and DB if India latency matters (see below). Consider a dedicated worker (see config changes) once imports approach the 800 s Pro function ceiling.

### India latency
- Today: browser in India, web proxy and API in iad1, DB in us-east. A request pays one India-to-US round trip (commonly in the order of 200 to 250 ms, unverified here) plus a negligible API-to-DB hop in the same region. Pages that issue several sequential calls pay this multiple times. This is acceptable for a first launch of a data-entry app but noticeable.
- Mumbai (bom1) for the API only: bad, because each DB query then crosses to the US or Singapore. Neon has no Mumbai region.
- Move both API and DB to Singapore (`sin1` plus `aws-ap-southeast-1`): India round trip likely about 50 to 80 ms (unverified). It means a new Neon project, a dump and restore (small data), connection string changes, and a re-pin of `api/vercel.json` regions plus the web function region. The `iad1`-specific comments in `api/app/db.py` and DEPLOY.md would need updating. Vercel function prices are higher outside iad1 (regional range up to $0.221 per CPU-hour versus $0.128); Singapore-specific prices are not fetched (unverified). Neon region pricing is not stated on the pages read (unverified).
- Decision timing: after launch, using real latency data (Vercel Speed Insights/analytics), not before.

### Config changes worth making
1. **Raise CAS capacity**: the 4 MB check and Vercel's 4.5 MB limit fall in the same place. Either compress or accept smaller PDFs with a clear message, or upload via a pre-signed object-storage URL later. Test with real multi-year CAS PDFs.
2. **Move heavy imports off request-time functions** if any exceeds about 4 minutes: Vercel Hobby cannot go past 300 s and Pro 800 s. The GitHub Actions `dev-data-refresh` workflow already runs these imports from a CLI; the same pattern (GitHub Actions cron against production) removes Vercel CPU use and the Hobby timing jitter. Keep the Vercel crons as backup or remove them.
3. **Neon compute settings**: on Launch, set a minimum compute and disable autosuspend only if cold starts hurt (the cost is the always-on bill). Keep the pooled URL for the app and the direct URL for migrations (already so).
4. **Neon history window**: set to 7 days on Launch (cost $0.20 per GB-month of changes) and still keep a nightly dump for off-platform recovery.
5. **Prune `mf_nav_history`** for schemes nobody holds, and cap or archive old rows (there is already a 10-year rule). This is the main storage lever.
6. **Cron placement**: if staying on Vercel cron, add a lightweight health check/alert (cron failures are only in 1-hour (Hobby) or 1-day (Pro) logs). Upgrade log retention via a log drain or Sentry.
7. **Separate dev from prod usage**: dev branch imports run on the same Neon account. On Free the 100 CU-hours are per project; branches share it, so the dev refresh competes with production compute. A separate Neon project for dev avoids this.
8. **Pool sizing**: the current 5 plus 3 per instance is fine. With high concurrency on Pro (many instances) always use the `-pooler` host (already documented).
9. Add a Vercel spend limit and Neon usage alert emails.

## 5. Open questions

1. Is the GitHub repo private, and will it move into a company org? (Affects Vercel Hobby eligibility and Actions minutes.)
2. What are the real durations of `/api/cron/securities`, `/amfi`, `/issuers` on production? Needed to judge the 300 s Hobby cap and Vercel CPU use (check production logs).
3. Actual Neon storage today (`pg_total_relation_size` per table), in particular `mf_nav_history` and `bond_master`.
4. Is the Neon Free minimum compute 0.25 CU? (Not confirmed in the pages fetched.)
5. How large are real CAS PDFs from CAMS/KFintech/MF Central for your users, and how many exceed 4 MB?
6. Will launch include sign-up open to anyone (abuse and rate limits) or invite-only (`ALLOWED_EMAILS`)? This affects both load and Hobby fair-use risk.
7. Does the company need data residency in India (privacy law) that would rule out US or Singapore hosting? Not researched; ask legal.
8. Target date and budget ceiling for Stage B so Pro and Launch can be switched on at the same time.
9. Backup policy beyond Neon's restore window (nightly dump destination and retention).
