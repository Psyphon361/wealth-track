# Launch checklist

Tick a box by changing `[ ]` to `[x]`. Strategy and decisions: [STRATEGY.md](STRATEGY.md). Research notes live next to this file. Last updated 2026-11-19 after the five research reports.

## A. Decisions (owner)
- [ ] Set the public-launch date (the early-adopter cutoff)
- [ ] Write the early-adopter rule in plain words (what is free, for whom, for how long)
- [ ] Decide which features are in the paid tier
- [ ] Choose the firm name
- [ ] Choose and register the domain (subdomain per product, homepage listing products)
- [ ] CA or lawyer check of the "insights, not advice" wording (SEBI)
- [ ] Hand the lawyer the question lists: legal-pages.md (13 questions) and data-sources-licenses.md
- [ ] Pick a feedback and analytics approach from the open questions in [feedback-button-design.md](feedback-button-design.md) and [usage-analytics.md](usage-analytics.md)

## B. Launch blockers (found by the research)
- [ ] **Data licences (biggest risk).** NSE, BSE, AMFI and IBJA terms do not allow our scraping for a public or commercial product. Per source: get a licence or written permission, or buy from a licensed vendor, or drop the feed. See [data-sources-licenses.md](data-sources-licenses.md)
  - [ ] AMFI: ask for written permission (NAV file, scheme master); mfapi.in and the Nifty 50 benchmark depend on it
  - [ ] NSE: licence from NSE Data & Analytics, or a licensed vendor; the NSE SGB and bond-rating JSON feeds are optional and can be dropped
  - [ ] BSE: redistribution licence or drop the BSE fallback
  - [ ] IBJA: subscribe to the official API (gold and silver rates and history)
  - [ ] Check terms still unreachable: NSDL bond list, DICGC bank list, ibja.co
  - [ ] Stop sending a browser User-Agent from the scrapers; add source credits and disclaimers in the app
  - [ ] Relabel the benchmark as the UTI Nifty 50 Index Fund (index-name trademark)
- [ ] **Vercel Pro.** The free Hobby plan is for personal, non-commercial use only; a company-run public product needs Pro (about $20 per seat per month). See [vercel-neon-limits.md](vercel-neon-limits.md)
- [ ] Neon plan: Free is for the soft launch only (100 compute-hours a month, 1 GB storage, 6-hour restore window); move to a paid plan before the public launch
- [ ] CAS upload: Vercel's 4.5 MB request-body limit is close to our 4 MB cap; test large PDFs
- [ ] Region decision: Neon has no Mumbai region; if moving, move API and DB together (Singapore)

## C. Launch hardening (build)
- [x] **1. Passkeys + Google sign-in (no passwords)** (built and committed locally, not pushed; prod `WEB_BASE_URL` and push pending, see DEPLOY §4 and SPEC §7)
- [ ] Open signup: replace the ALLOWED_EMAILS invite list and add rate limits on signup (no email verification needed: Google verifies the email)
- [ ] Signup consent checkbox and age gate (DPDP)
- [ ] Self-serve account deletion (only an admin CLI `deactivate` exists today)
- [ ] Data export for the user
- [ ] Purge old `login_attempts` rows (no purge exists)
- [ ] Legal pages: privacy policy, terms, disclaimer, grievance/contact page, deletion page; pricing, refund and cancellation before payments. See [legal-pages.md](legal-pages.md) (18-item DPDP product checklist inside)
- [ ] Feedback button and page, v1 tasks T1-T5 (migration 0035). See [feedback-button-design.md](feedback-button-design.md)
- [ ] Usage analytics v1: first-party `usage_events` table plus beacon, 4 tasks (migration number 0036 if feedback goes first). See [usage-analytics.md](usage-analytics.md)
- [ ] Error monitoring (Sentry free tier) and an uptime pinger
- [ ] `grandfathered_at` flag on users (early-adopter marker)
- [ ] Database backups and a tested restore
- [ ] Upgrade Next.js (16.4.3 reports a security vulnerability)

## D. Research (done 2026-11-19)
- [x] Data sources and licences: docs/launch/data-sources-licenses.md
- [x] Legal pages: docs/launch/legal-pages.md
- [x] Vercel and Neon limits: docs/launch/vercel-neon-limits.md
- [x] Feedback button and page design: docs/launch/feedback-button-design.md
- [x] Usage analytics: docs/launch/usage-analytics.md

## E. Business
- [ ] Register the firm
- [ ] Payment gateway account (needs the firm)
- [ ] Homepage listing all products
- [ ] Subdomain for this product
- [ ] Google Sign-In brand verification on the final domain (needs the privacy policy and homepage)

## F. Marketing
- [ ] Create the social-media agent (after name and tone are decided)
- [ ] Friend sets up Instagram and Twitter/X accounts
- [ ] First invite list for word-of-mouth soft launch

## G. Later (paid features)
- [ ] Tax optimisation and tax-loss harvesting
- [ ] Mutual fund overlap analysis (needs a licensed source for fund portfolio holdings)
- [ ] AI-powered insights
- [ ] Paywall and billing

## H. Existing product backlog (parked)
- [ ] Dead-code cleanup phases 3 and 4 (parked by the owner for now)
- [ ] Next product feature: Paid From on Buy more / Buy more for stocks / ranking items 6-9
