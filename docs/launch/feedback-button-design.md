# Feedback button and page: design

Status: proposal for owner review. No code written. Checklist item: B "Feedback button and page".

## 1. Recommendation

- **Build, do not buy.** One Postgres table plus three small endpoints, reusing the auth, dialog, toast and rate-limit patterns already in the repo. Third-party boards add a data processor for a financial app, charge per tracked user at scale, and cannot see our in-app context safely.
- **Button lives in the top bar user menu and the sidebar footer.** Primary entry: a "Send Feedback" item in the account menu (next to Edit Name) plus a visible "Feedback" link at the bottom of the sidebar (above "Recently deleted"). On phones the sidebar sheet carries the link. No floating launcher in v1 (it covers grids and the mobile bottom area).
- **The button opens a dialog** (mirrors `EditNameDialog`). A full page `/feedback` is the "My feedback" history (v1.5, see 2.6) and the target for the sidebar link.
- **Form asks four things:** Type (Select: Bug, Idea, Question, Praise), Message (required, 10-2000 chars), Reply Email (optional, prefilled from account, only if user ticks "You can contact me about this"), and a read-only "What We Attach" line.
- **Auto-attached context is technical only:** page path (no query string), app version, viewport, user id (server side, from the token). Never amounts, holdings, names or screenshots in v1.
- **Owner triage v1:** an owner-only page `/admin/feedback` (gated by `OWNER_EMAIL`, which already exists in config) with status and type filters, plus a nightly/weekly email digest in v2. CSV export in v2.
- **NPS/CSAT prompt is v2**, shown once after the user's 3rd distinct-day visit with at least one holding, with a 90-day cooldown.

## 2. UX design

### 2.1 What the research says (paraphrased)

- Widgets beat standalone forms because they are reachable in context; keep the launcher visible but not competing with primary actions, and adapt to small screens ([Upvoty](https://upvoty.com/blog/in-app-feedback-widget-saas-product), [Olvy](https://olvy.co/blog/feedback-widget-template-for-saas-with-example/)).
- Common compact form: category selector (bug / feature / praise / other), a text box, optional screenshot ([Olvy](https://olvy.co/blog/feedback-widget-template-for-saas-with-example/)). Do not offer categories the team cannot act on.
- Useful automatic context: page URL, browser and viewport, release version, category ([DEV Community](https://dev.to/hauju/in-app-feedback-for-saas-why-widgets-beat-forms-in-2026-24nm)).
- Screenshots: never capture silently, let the user review and remove, warn about sensitive data ([Upvoty](https://upvoty.com/blog/in-app-feedback-widget-saas-product)). For a wealth app this argues for no screenshots in v1.
- Survey prompts work after a meaningful action, not at login or mid-task, with a global cooldown; repeated prompts raise response but lower score trustworthiness ([Refiner timing](https://refiner.io/blog/in-app-survey-timing/), [Refiner NPS](https://refiner.io/blog/in-app-nps/), [Userpilot](https://userpilot.com/blog/when-to-send-nps-survey/)). Reply to low scores within about 48 hours ([Produktly](https://produktly.com/blog/blog/in-app-nps-surveys-guide)).
- Most sources are vendor blogs; treat thresholds as starting points.

What makes people submit: low friction (one required field), a type that pre-frames what to write, a visible promise that a human reads it, and a reply or status change that proves it. Hence the My feedback page.

### 2.2 Placement

| Surface | Desktop | Phone |
|---|---|---|
| Account menu (`components/user-menu.tsx`) | "Send Feedback" item with a `MessageSquare` icon, between Edit Name and Log Out | same (the menu already exists on phones) |
| Sidebar footer (`components/app-sidebar.tsx`) | "Feedback" link to `/feedback`, above "Recently deleted" | inside the sidebar sheet |
| Global search actions (`lib/search/static-entries`) | "Send Feedback" action (opens dialog) | same |
| Landing page footer | `mailto`-free: link to `/login?next=/feedback`; optional, v2 | |

The menu item and the search action open the dialog from anywhere with the page path captured. The sidebar link goes to the history page, which also has a "Send Feedback" button.

### 2.3 Dialog flow

Title "Send Feedback". Helper text under title: "We read every message. Please don't include account numbers or passwords."

Fields (top to bottom):
1. **Type** — themed `Select` (no native), options in Title Case: Bug, Idea, Question, Praise. Default: Idea. (Question gets a reply path; Praise needs no reply.) Segmented control is an alternative; Select is chosen for rule 1 and 11 consistency.
2. **Message** — themed textarea (`text-base` on phones), placeholder varies by type ("What went wrong? What did you expect?" for Bug). Live counter at 1800+ characters.
3. **Allow follow-up** — checkbox "You can contact me about this". When ticked, an **Email** field appears prefilled with the account email, editable. When unticked, the email is not stored.
4. **What we attach** — muted read-only line: "Attached automatically: the page you're on (/portfolio/mf), app version, and screen size. Never your amounts or holdings." An info popover (pattern: `components/analytics/card-info.tsx`) shows the exact values for this submission.

Footer: Cancel, Send (pending: spinner and "Sending…", all fields disabled via the existing `FormDisabledContext` pattern).

Success: dialog closes, toast from API (message + description). Error: field errors inline under the field (from 422 detail, same as `NameForm`), other errors as toast via `notify.error`. Network failure uses the existing fixed text. A draft in the textarea survives accidental close (kept in memory for the session; localStorage optional, wrapped in try/catch).

### 2.4 Validation and wording

Wording lives in the API (`api/app/schemas/feedback.py`) and is mirrored verbatim in `web/lib/feedback.ts`, with a parity test (same pattern as `test_edit_guards` web-constant check and `web/lib/profile.ts` / `clean_name`). Proposed:

| Rule | Message |
|---|---|
| Message empty | "Tell us a little about it." |
| Message under 10 chars after trim | "Please write at least 10 characters." |
| Message over 2000 chars | "Keep it under 2,000 characters." |
| Type missing/invalid | "Choose what this is about." |
| Email required when follow-up ticked | "Enter an email so we can reply." |
| Email invalid | "Enter a valid email address." |
| Email over 254 | "That email address is too long." |

Success outcome: message "Thanks for the feedback", description "We've received it and read every message." Rate limit (429): message "Slow down a little", description "You've sent a lot of feedback today. Please try again tomorrow." Duplicate within 60 s (same text): idempotent success, no second row.

Normalisation: trim, collapse runs of blank lines, strip control characters, NFC. Same function in API; web mirrors for the live check only.

### 2.5 Auto-attached context and how the user sees it

Attached by the web client: `page_path` (pathname only, query and hash stripped, max 200; holding ids in `/portfolio/mf/<id>` are replaced by `:id`), `app_version` (build id from env, e.g. git SHA short), `viewport` ("1440x900"), `locale` not needed. Attached by the API: `user_id` (from token), `created_at`, user-agent family (trimmed to 120 chars) taken from the request header.

Not attached, ever: amounts, holding names, balances, net worth, screenshots, IP address (rate limit uses user id). The info popover lists the exact values so what is sent equals what is shown.

### 2.6 "My feedback" page: needed in v1?

**Not for the first release; ship in v1.5 (within the first month).** v1 needs only the dialog and the owner page. Reason: history/status only pays off once the owner has started replying. When added: `/feedback` lists the user's submissions (date, type, first 120 characters, status pill, reply if any), with the grid-style empty state inside the table ("You haven't sent any feedback yet") and skeletons while loading. Statuses shown to users: Received, Under Review, Planned, Done (plus Declined shown as "Closed"). Optional owner reply is text (max 1000), shown inline. A reply is never emailed in v1.5 unless the user ticked follow-up.

Public voting board (Canny-style) is out of scope: with a small early-adopter base it splits attention and exposes users' words publicly.

## 3. Owner side

- **v1: owner page `/admin/feedback`.** Hidden unless the signed-in email equals `OWNER_EMAIL`; API enforces it (404 for others, not 403, so the route does not advertise itself). Table (themed, paged 20): date, user (email or name), type, status, message preview, page path. Filters: Type, Status. Row opens a detail dialog: full message, context, contact consent and email, status Select, internal note, reply box.
- **Statuses (owner):** New, Under Review, Planned, Done, Closed. User sees: Received, Under Review, Planned, Done, Closed. "New" shows as "Received".
- **Tagging:** v1 has one free-text `tag` (max 40) per item plus the type. Tag chips come in v2 only if needed.
- **Replying:** v1.5 in-app reply text. Email reply is manual from the owner's mailbox to the stored address when consent is given. Automatic email waits for the transactional email setup that password reset and email verification already need on the launch checklist.
- **Digest:** v2 weekly email (or a daily cron to the owner) listing new items, via the existing `/api/cron/*` bearer pattern and the same email sender as password reset.
- **Export:** v2 `GET /api/admin/feedback/export.csv` (owner only).
- **Early adopters:** the user row shows a "Grandfathered" badge once `grandfathered_at` exists (checklist B). Triage rule of thumb: answer every Question and Bug from a grandfathered user within 48 hours. Praise from early adopters can be tagged `testimonial` (ask first before using publicly).

## 4. Technical design (no code)

### 4.1 Table `feedback` (migration `0034_feedback`)

| Column | Type | Notes |
|---|---|---|
| id | integer/bigint PK | match existing `base.py` convention |
| user_id | FK users, ON DELETE SET NULL | keep feedback if the account is deleted; null user shown as "Deleted user" |
| type | varchar(16) | CHECK in (bug, idea, question, praise) |
| message | text | CHECK length 10..2000 |
| contact_ok | boolean not null default false | |
| reply_email | varchar(254) null | CHECK: not null only when contact_ok |
| page_path | varchar(200) null | |
| app_version | varchar(40) null | |
| viewport | varchar(16) null | |
| user_agent | varchar(120) null | |
| status | varchar(16) not null default 'new' | CHECK in (new, review, planned, done, closed) |
| tag | varchar(40) null | |
| owner_note | text null | CHECK length <= 2000; never returned to users |
| reply | text null | CHECK length <= 1000 |
| replied_at | timestamptz null | |
| message_hash | varchar(64) | sha256 of normalised message, for the duplicate guard |
| created_at, updated_at | timestamptz | from the mixin pattern |

Indexes: (user_id, created_at desc), (status, created_at desc). Put CheckConstraints in the model `_checks` tuple and the migration with identical names (repo gotcha; add a `test_migration_0034` in the `test_migration_0032` style). Add a retention note: feedback is kept while the account exists; owner can delete a row (hard delete, owner endpoint v2).

### 4.2 API (router `api/app/routers/feedback.py`, schemas `api/app/schemas/feedback.py`, service `api/app/services/feedback.py`)

All use `current_user` (Bearer) except the admin ones, which also require `user.email == settings.OWNER_EMAIL` (404 otherwise).

| Method, path | Body / query | Result |
|---|---|---|
| POST `/api/feedback` | `type`, `message`, `contact_ok`, `reply_email?`, `page_path?`, `app_version?`, `viewport?` | 201 `Outcome` (+ `id`); 422 field messages; 429 limit |
| GET `/api/feedback` (v1.5) | `page`, `page_size=10` | the caller's items: id, type, message, status label, reply, replied_at, created_at |
| GET `/api/admin/feedback` | `type?`, `status?`, `q?`, paging | rows with user email, all fields |
| PATCH `/api/admin/feedback/{id}` | `status?`, `tag?`, `owner_note?`, `reply?` | `Outcome` |
| GET `/api/admin/feedback/export.csv` (v2) | filters | CSV, formula-injection safe (prefix `'` on cells starting with `= + - @`) |

Limits and anti-spam: signed-in only (open signup must have email verification first, otherwise sign-up spam becomes feedback spam); 10 submissions per user per rolling 24 h and 3 per 10 minutes, counted from the table itself (no new infra, same idea as `login_attempts`); duplicate guard (same user + `message_hash` within 10 minutes returns the same success without a row); request body cap 8 KB at the router; extra fields ignored; context strings truncated server-side, never trusted. No captcha in v1 (auth is the gate); add Turnstile only if abuse appears.

Messages: all outcomes return `message` + `description` per rule 2, defined next to the validation strings in `schemas/feedback.py`. Add a section to `docs/SPEC.md` ("10. Feedback") and update AGENTS.md layout in the same change.

### 4.3 Web files (following the repo layout)

- `web/components/feedback/feedback-dialog.tsx` — dialog and form (mirrors `edit-name-dialog.tsx`: `Dialog`, `Loader2` pending, inline field errors from 422, `notify`).
- `web/components/feedback/feedback-context.ts` — collects page path (id-masked), viewport, version.
- `web/lib/feedback.ts` — rules, messages (parity with API), types and labels, `titleCase` options (vitest `feedback.test.ts`).
- `web/components/feedback/feedback-provider.tsx` — lets the user menu, sidebar and search open one shared dialog.
- `web/app/(app)/feedback/page.tsx` + `web/components/feedback/my-feedback.tsx` (v1.5) — table with pending skeleton and empty-state-in-grid.
- `web/app/(app)/admin/feedback/page.tsx` + `web/components/feedback/admin-feedback.tsx` (v1) — owner table and detail dialog; page calls the API and shows a not-found state on 404.
- Edits: `user-menu.tsx` (menu item), `app-sidebar.tsx` (link), `lib/search/static-entries` (action), `site-header.tsx` (breadcrumb labels for `/feedback`, `/admin/feedback`), `proxy.ts` (nothing: routes sit behind the existing auth cookie rule).
- Rendering: show messages as plain text in React (no `dangerouslySetInnerHTML`, no markdown) with `whitespace-pre-wrap` and `break-words`.

### 4.4 Tests

API: validation boundaries (9/10/2000/2001 chars, bad email, contact_ok false drops email), rate limits (11th in 24 h is 429, burst of 4), duplicate guard, context truncation and path stripping, owner gating (404 for non-owner on admin routes, other user's items not listed), status transitions, user deleted leaves row, `test_migration_0034`, DB CHECK rejection test, OpenAPI snapshot refresh, message parity web vs API (existing contract test pattern), CSV injection test (v2). One pg test for the rate-limit count under two overlapping sessions is optional. Web: vitest for `lib/feedback.ts` rules and context masking; browser click-through by the orchestrator (dialog on desktop and phone width, pending state, error, success, search action).

### 4.5 Security and privacy

- Auth required; owner routes gated server-side by `OWNER_EMAIL` comparison, never by a client flag.
- Financial app: no holdings, amounts, names of holdings or screenshots are auto-attached. The path mask removes ids; query strings (which could carry search terms) are dropped. The form tells users not to paste account numbers or passwords. Add a privacy-policy line (see `legal-pages.md`): feedback is stored with the account, used to improve the product, deleted on request.
- Contact consent is explicit and stored as a boolean; the email field is saved only when consent is ticked (data minimisation; DPDP Act-friendly wording to be checked by the lawyer on the launch checklist).
- Data stays in the existing Neon Postgres, so no new processor and residency matches the rest of the data.
- XSS safe: plain-text rendering only; length caps; CSV export neutralises formulas.
- Logs must not print message bodies at info level.

## 5. Build vs buy

| Option | Cost | India data residency | Effort | Control / fit |
|---|---|---|---|---|
| **Own table + owner page** | Free (a few KB per row in existing Neon) | Same as app DB | About 3-4 builder tasks for v1 | Full: auth, context, wording from API, status, link to grandfathered flag |
| Canny | Free plan about 25 tracked users; paid from about $79/month ([Formbricks](https://formbricks.com/blog/canny-pricing), [Featurebase](https://www.featurebase.app/blog/canny-pricing)) | US-hosted, no India option known | Low (embed + SSO) | Needs user identity sync (shares emails with a third party); public board by default |
| Featurebase | Vendor says free plan with unlimited end users, paid from about $29/seat/month; a third-party listing disagrees, verify before relying ([Featurebase](https://www.featurebase.app/blog/canny-pricing)) | Not verified | Low | Boards, roadmap, changelog; still a third-party processor |
| Formbricks | Open source, self-host free or cloud tier | Self-host in an India region possible | Medium (host a service) | Good for in-app NPS surveys in v2; extra infra to run |
| Tally / Google Forms | Free | Google: global; Tally: EU | Very low | No identity or context, cannot tie to a user safely; fine as a stopgap `mailto`-level channel |

Pricing figures are from vendor comparison pages and change often; confirm before committing. Conclusion: own table for v1 (identity, context, status all native and nothing leaves our database). Revisit Formbricks (self-hosted) or a roadmap tool only if the user base grows past what one owner can triage, or if a public roadmap is wanted for marketing.

## 6. Phased build plan

Per repo rules: tasks for builders; orchestrator plans, reviews, verifies UI in a browser. Medium-risk (auth gating on the owner routes): one advisor diff review for T2.

### Phase 1 (v1 minimal, launch-blocking)

**T1. Table, model, migration.** Goal: `feedback` table. Files: `api/app/models/feedback.py`, model registry import, `api/alembic/versions/0034_feedback.py`, `api/tests/test_db_constraints.py` additions, `api/tests/test_migration_0034.py`. Acceptance: `alembic upgrade head` on a spare db, `pytest -q -m "not pg"` for those files, constraint names match. Deps: none.

**T2. Submit and owner endpoints.** Goal: POST `/api/feedback`, admin list and PATCH, rate limits, duplicate guard, messages. Files: `api/app/schemas/feedback.py`, `api/app/services/feedback.py`, `api/app/routers/feedback.py`, `api/app/main.py` (register), `api/tests/test_feedback.py`, OpenAPI snapshot refresh. Acceptance: `cd api && .venv/bin/python -m pytest -q -m "not pg" tests/test_feedback.py tests/contract`; curl on port 8010 with a probe account: 201, 422, 429, owner-only 404. Deps: T1. Advisor diff review (auth/gating).

**T3. Web dialog and entry points.** Goal: working dialog from menu, sidebar and search. Files: `web/components/feedback/*`, `web/lib/feedback.ts`, `web/lib/feedback.test.ts`, edits to `user-menu.tsx`, `app-sidebar.tsx`, search static entries, `site-header.tsx`. Acceptance: `cd web && npm run lint && npm test && npm run build`; parity test with API messages; browser: pending state, inline errors, success toast text from API, phone width, no native controls. Deps: T2.

**T4. Owner page.** Goal: `/admin/feedback` list, filters, detail dialog with status, tag, note. Files: `web/app/(app)/admin/feedback/page.tsx`, `web/components/feedback/admin-feedback.tsx`, breadcrumb edit. Acceptance: lint/build; owner sees rows, a non-owner gets the not-found state; empty state inside table; Title Case filter options. Deps: T2 (parallel with T3 if files differ; both touch `site-header.tsx`, so run T4 after T3).

**T5. Docs.** SPEC section "Feedback", AGENTS.md layout lines, STATUS, checklist tick. Haiku chore. Deps: T1-T4.

### Phase 2

- **T6 (v1.5). My feedback page and replies:** GET `/api/feedback`, `/feedback` page, reply field in admin; files `routers/feedback.py`, `my-feedback.tsx`, page. Acceptance: user sees only own rows and reply; tests for isolation.
- **T7. Digest and export:** cron `/api/cron/feedback-digest` (bearer `CRON_SECRET`), CSV export with injection test; needs the transactional email sender from the password-reset task.
- **T8. NPS/CSAT prompt:** one-question 0-10 card (not a modal) after the 3rd distinct-day visit with at least one holding, never within 90 days of the last answer or dismissal, never on first session, never mid-form; stored as type `nps` with score column (new migration). Low scorers get an optional "What could be better?" and the follow-up consent box.
- **T9. Optional:** user-initiated screenshot with preview and crop, only if bug reports lack detail; tags; public roadmap.

## 7. Open questions for the owner

1. Is a private channel (no public board or voting) acceptable for launch? Recommended: yes.
2. Who replies and how fast: promise "we read every message" only, or a response-time promise to early adopters?
3. Reply by email: wait for the transactional email setup (password reset, verification) or send manual mails at first?
4. Should the owner account be the only triager (`OWNER_EMAIL`), or do you want a second admin (friend, support)? That needs a small `is_admin` flag instead.
5. Is the Idea/Bug/Question/Praise set right, or do you want "Data Issue" (wrong price or NAV) as a fifth type? It is probably the most common real report for this app.
6. Do you want feedback visible to testimonial use (ask-before-use flag)?
7. Retention and deletion wording for the privacy policy (lawyer check): delete feedback when the account is deleted, or keep anonymised?
8. Landing-page access for logged-out visitors (contact link) now or later?
9. NPS: yes for v2, and what is the target response size before you act on it?
