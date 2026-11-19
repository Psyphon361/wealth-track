# Legal pages for public launch: research notes

**Research, not legal advice. Have an Indian lawyer review every page and every claim below before launch.** Fetch date for all URLs: 2026-11-19. Most legal claims below come from law-firm or press summaries, not the Gazette text; where I could not confirm something it is marked **[UNCONFIRMED]**. All quoted wording is skeleton DRAFT text with [placeholders].

## 1. What the app actually does (facts the policies must match)

From `api/app/models/*`, `services/auth.py`, `google_auth.py`, `purge.py`, SPEC §7 and §5:

- **Account data:** email (unique, lower-cased), optional full name (≤ 80), argon2id password hash (NULL for Google-only accounts), `google_sub`, `is_active`, `last_login_at`, `created_at`, `updated_at`.
- **Google sign-in:** scope `openid email profile`; we store `google_sub`, email, and the name from the ID token (only if no name set). No Google API data beyond sign-in is used. Needs `email_verified`.
- **Sessions:** httpOnly, SameSite=Lax cookies `wt_access` (15 min), `wt_refresh` (30 days); `wt_oauth` (10 min, sign-in flow), `wt_auth_error` (60 s). `refresh_tokens` rows hold a SHA-256 hash, family id, expiry, revoked/replaced times. Browser storage also keeps recent searches (`wt.search.recent`, localStorage) and a one-shot Reinvest prefill (sessionStorage). All are strictly functional; no analytics or ad cookies today.
- **Abuse control:** `login_attempts` (email, time, success) feeds a 5-failures-in-15-minutes limit. **I found no purge for this table** (grep of `api/app` for delete/purge references returned nothing) so retention is currently unbounded; decide a period (for example 90 days to 1 year) and add a purge.
- **Holdings data:** ten asset types entered by hand (names, amounts, dates, free-text notes, categories, account/folio-like labels); MF transactions, SIPs, sales/settlements, "paid from" links. Financial data is user-entered; no bank, broker or demat connection.
- **CAS import:** PDF and its password are parsed in memory and never stored; only the rows the user ticks are saved.
- **Deletion today:** holding delete is a soft delete (`deleted_at`); `purge.py` hard-deletes after 30 days (`RETENTION_DAYS = 30`), daily cron. Users and tokens cascade on user delete (FK `ON DELETE CASCADE`) but **there is no self-serve account deletion, only the admin CLI `deactivate`** (`app/jobs/users.py`). No data export either.
- **Access model today:** invite-only (`ALLOWED_EMAILS`); this must change for public launch.
- **Processors:** Vercel (web and API hosting, request logs), Neon Postgres (US East), Google (sign-in). Backups held by Neon (retention per plan; check).
- **Master data** (stock, MF, NAV, IBJA rates) is public market data, not personal.

## 2. Summary: required pages

| Page | Why required | When | Owner |
|---|---|---|---|
| Privacy Policy | IT (SPDI) Rules 2011 rule 4 requires a published policy for anyone collecting sensitive personal data (passwords and financial information are listed categories in the Rules **[confirm category list with counsel]**); IT Rules 2021 r.3(1)(a) for intermediaries; DPDP Rule 3 notice (from 13 May 2027); Google OAuth consent screen requires a policy on the same domain as the homepage; Razorpay lists it. | Before public launch | Founder + lawyer |
| Terms of Service | Contract basis; IT Rules 2021 r.3(1)(a) "rules and regulations / user agreement" (applies if we are an "intermediary", arguable for a personal tool, **[UNCONFIRMED]**); Google consent screen links an optional ToS; Razorpay lists T&C. | Before public launch | Founder + lawyer |
| Disclaimer (not SEBI-registered, information only) | SEBI (Investment Advisers) Regulations 2013 registration trigger; limits liability for data accuracy. | Before public launch | Lawyer |
| Grievance Officer / Contact page | SPDI Rules: grievance officer, resolve within one month (rule numbering differs across sources); IT Rules 2021 r.3(2): acknowledge in 24 h, resolve in 15 days (if intermediary); DPDP Rule 9 publish contact; Rule 14 publish how rights are exercised. | Before public launch | Founder |
| Account and data deletion page | DPDP s.12 erasure right and Rule 8 (from 13 May 2027); Google Play/App Store style norms if apps follow. Cheap to do now. | Before launch (page), full self-serve by 13 May 2027 | Code + founder |
| Subprocessors / data location list | Transparency for notice (DPDP Rule 3) and cross-border statement; can sit inside the Privacy Policy. | With Privacy Policy | Founder |
| Cookie notice | No India law requires a cookie banner as such; strictly-necessary cookies need no consent. Once analytics or marketing trackers are added, DPDP consent applies to personal data they collect. Put a short "Cookies and local storage" section in the Privacy Policy now; add a consent control when analytics ship. | Section now; banner with analytics | Code later |
| Pricing page, Refund & Cancellation, Contact, About | Razorpay business-website-details page lists About us, Contact us, Pricing, Terms, Privacy and a Refunds policy as expected for activation (the same page notes policy pages are not listed for apps; another Razorpay FAQ says they are no longer required at Master KYC, so the rule is **unclear**). Stripe India: check at onboarding **[not researched]**. | Before payments | Founder |
| Shipping policy | Not applicable (digital service). Razorpay's US page lists it; the India page does not. State "not applicable" only if a gateway asks. | n/a | n/a |
| AI features notice | No Indian statute found that mandates it; SEBI states AI use must be disclosed by registered advisers (not us). Voluntary but wise: say what data goes to an AI provider. | Before AI features | Founder |

## 3. Legal background, with what is confirmed

### DPDP Act 2023 and DPDP Rules 2025

- Rules notified 13/14 Nov 2025 (sources differ by a day). Commencement: Board set-up and definitions immediately; consent-manager registration (Rule 4) at 12 months (about 13/14 Nov 2026); Rules 3, 5-16, 22, 23 (notice, consent, security, breach, retention, children, rights, cross-border) at 18 months, about **13/14 May 2027**; s.43A IT Act (the SPDI Rules' basis) is repealed then. Sources: https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/ and https://www.amsshardul.com/insight/enforcement-of-the-dpdp-act-and-notification-of-the-dpdp-rules/ and https://www.mirvolegal.com/insights/dpdp-rules-2025-compliance-timeline/ (all fetched 2026-11-19). The primary PIB PDF (https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf) would not decode with my tools; the MeitY Act PDF returned HTTP 403. **So section and rule numbers are from secondary sources.**
- **Uncertain:** MeitY floated cutting the 18 months to 12 (feedback closed 4 Feb 2026; reports mention Significant Data Fiduciaries). The Mirvo guide (as of 20 Sep 2026) and another guide (11 Oct 2026) found no amending notification; I could not check the Gazette. https://www.business-standard.com/technology/tech-news/meity-may-cut-compliance-timeline-for-key-dpdp-rules-to-12-months-126012201293_1.html. A Removal of Difficulties Order (5 Oct 2026, only wording fixes to ss.9(1) and 10(2)(c)(ii)) is reported at https://www.india-briefing.com/news/dpdp-removal-of-difficulties-order-2026-consent-data-audit-47274.html/ , which also says ss.9 and 10 commence 13 March 2027: that date conflicts with every other source, treat as an error until checked against the Gazette. Recommendation: plan to comply at public launch, not on 13 May 2027, because users joining now will be covered by consent records you cannot recreate later.
- **Obligations that matter for us (secondary sources, plus the Act as I know it; verify):**
  - Notice (Rule 3): itemised description of data and purpose, plain language, separate from other terms, contact details, how to withdraw consent, exercise rights and complain to the Board.
  - Consent (s.6): free, specific, informed, unambiguous, withdrawal as easy as giving it. Storing holdings to run the service is the consented purpose; a signup checkbox plus notice link is the usual pattern.
  - Rights: access, correction/erasure, grievance redressal, nominate another person (Rule 14 publication of how). Grievances: some sources say "reasonable period", one says 90 days **[UNCONFIRMED]**.
  - Erasure (Rule 8): delete once purpose ends; at least 48 hours' prior notice before erasure for inactive/other cases; keep logs at least one year. Reconcile with the 30-day purge: erasure on request needs a hard delete path.
  - Breach (Rule 7): notify the Board without delay with initial details and fuller report later (reported as "within hours"/72 hours for the detailed report **[confirm]**), and each affected user without delay.
  - Security (Rule 6): encryption, access control, logging, backups. Already partly met (argon2id, hashed refresh tokens, httpOnly cookies).
  - Children (Rule 10, s.9): under 18 needs verifiable parental consent; no tracking, behavioural monitoring or targeted advertising to children. Simplest: 18+ only, stated in Terms and checked at signup. A self-declared age gate is not "verification" but avoids processing children by design; ask counsel.
  - Cross-border (s.16, Rule 15): transfers are allowed unless a country is restricted by notification; stricter localisation applies to Significant Data Fiduciaries only. Neon US East is therefore not a bar today **[UNCONFIRMED, check notifications]**; disclose it.
  - Penalties go up to a few hundred crore rupees per breach of security safeguards or notification duties (figure not verified in this session; check Act Schedule).
  - Possible startup/small-company relaxations under s.17(3) exist in principle; I found none notified. **[UNCONFIRMED]**
- Until 13 May 2027 the older regime applies: s.43A IT Act and SPDI Rules 2011: published privacy policy (rule 4), written/electronic consent before collecting sensitive data (rule 5), retention only as needed, grievance officer with one-month resolution. Summaries: https://www.mondaq.com/india/data-protection/626190/information-technology-reasonable-security-practices-and-procedures-and-sensitive-personal-data-or-information-rules-2011 (fetched via search 2026-11-19; secondary).

### IT Rules 2021
Intermediaries must publish a privacy policy and user agreement (r.3(1)(a)) and have a grievance officer who acknowledges within 24 hours and resolves within 15 days (r.3(2)). Source: government FAQ cited in search results (https://static-ai.asianetnews.com/FAQ_Intermediary_Rules_2021.pdf, secondary host). Whether a private, user-data-only app is an "intermediary" is arguable; adopting the 24 h / 15 day target is cheap insurance.

### Google OAuth
Official: https://support.google.com/cloud/answer/13464321 and https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification (fetched 2026-11-19). Homepage on a domain you own and verify (via Search Console), describing the app (not login-only), linking the privacy policy; privacy policy on the same domain, linked from homepage and consent screen, explaining how Google user data is accessed, used, stored and shared; authorised domains must include homepage, policy and ToS domains. An External, Published app showing a name or logo needs brand verification; apps in Testing have a user cap and limited refresh-token life (exact numbers not stated on the pages I read). Scopes openid/email/profile are non-sensitive, so no scope review (I did not find an explicit sentence on this; confirm in console). The existing landing page at `/` may qualify as the homepage if it describes the product and links `/privacy`.

### Razorpay / Stripe
Razorpay: https://razorpay.com/docs/payments/dashboard/account-settings/business-website-details/ lists About us, Contact us, Pricing details, Terms, Privacy, Refunds policy for websites; instant checks validate the pages; without them no live keys. It does not say what each page must contain. A Razorpay payments FAQ (via search results) says policy pages are no longer required at onboarding under the new Master KYC; I could not confirm this. Stripe India: not researched. Third-party advice: state refund timelines concretely.

### SEBI
- Investment Advisers Regulations 2013: "investment advice" is advice relating to investing in, purchasing, selling or otherwise dealing in securities or investment products; "investment adviser" is a person who does so for consideration (secondary reproductions, e.g. https://www.taxtmi.com/article/detailed?id=2038; current consolidated text not retrieved). Registration is needed for a person giving such advice for consideration, so a **paid tier that gives personalised buy/sell/switch/harvest recommendations is the risk case**, and "free" does not clearly remove it **[ask counsel]**. The December 2024 amendments reportedly limit "investment advice" to securities within SEBI's purview, bar "trading calls" by IAs, and require disclosure of the extent of AI use by registered advisers (https://www.azbpartners.com/bank/overhaul-of-the-regulatory-framework-for-investment-advisers-and-research-analysts/, 2025-02-03).
- Finfluencer circular (Jan 2025): regulated entities may not associate with unregistered advisers; educators may not give advice or performance claims. Source: https://www.legal500.com/developments/thought-leadership/securities-law-update-sebi-imposes-restrictions-on-intermediaries-and-finfluencers/ (secondary). A SEBI order reportedly treats buy/sell calls or trading signals as advice even if labelled education. SEBI is using AI surveillance on advice-like content.
- I found no SEBI circular specifically on portfolio trackers or AI insight tools.

### Safe wording rules for features (design guidance, not legal advice)
Describe what is, not what to do. Use "Your equity is 62% of your portfolio", "Funds A and B hold 40% of the same stocks", "Selling this lot today would be long-term; estimated tax is [x]", "Loss lots you could realise (estimate)". Avoid "you should sell/switch/buy", "best fund", ranked picks, return promises, target prices, personalised tax-saving instructions, and any prompt or AI output that ends in a recommendation. Show assumptions, data date, a "not advice, verify with a registered adviser or CA" line near tax and overlap cards, and apply the same filters to AI-generated text (post-filter or template it). Do not push sales of specific products; do not take commissions (distribution plus advice conflict).

## 4. Common structure of comparable Indian apps' policies (structure only)
Typical finance/portfolio apps publish: Privacy Policy (what we collect, how we use, sharing, retention, security, rights, children, cross-border, cookies, grievance officer, changes, contact), Terms of Use (eligibility, account, acceptable use, your data, our IP, no advice, third-party data sources, disclaimers, liability cap, termination, governing law and courts, grievance), a short "Disclosure/Disclaimer" footer line on every page, and a Contact/Grievance block with officer name, email and response time. I did not fetch specific sample policies; this comes from general knowledge and the third-party onboarding guide at https://echai.ventures/startingup/website-landing/what-are-the-boring-legal-and-trust-pages-privacy-terms-refund-i-need-before-i-take-money-or-emails-on-my-site (search result only, not opened).

## 5. Per-page outlines and DRAFT skeleton clauses

### 5.1 Privacy Policy (`/privacy`)
**Outline:** 1 Who we are (the Company, address, contact) · 2 What we collect (table: data, source, purpose, legal basis) · 3 What we do not collect (no bank logins, no CAS file or password stored, no broker access) · 4 How we use it · 5 Who sees it (processors table: Vercel, Neon, Google; later analytics, payments, AI providers) · 6 Where it is stored (US East; transfer note) · 7 How long (account life; deleted holdings 30 days then purged; tokens up to 30 days; login attempts [period]; backups [period]; logs [period]; one-year log duty) · 8 Security · 9 Cookies and local storage (list names) · 10 Your rights and how to use them (access/export, correction, erasure, withdraw consent, nominate, complain; in-app path plus email) · 11 Children (18+) · 12 Breach notification promise · 13 Grievance Officer · 14 Changes (notice by email/in-app, dated versions) · 15 Contact.

**Facts to state:** the list in section 1; Google sign-in shares only email, name and Google ID; no sale of data; no ads. Update when analytics, feedback form, payments or AI arrive (each needs a new line and, for DPDP, fresh notice).

**DRAFT clauses:**
1. "We collect your email, an optional name, and the portfolio details you type or import. If you use Google sign-in we receive your email, name and Google account ID from Google; we do not receive your Google password or other Google data."
2. "We use this data only to run Wealth Tracker for you: to show your portfolio, calculate values and estimates, and keep your account secure. We do not sell it or use it for advertising."
3. "Imported mutual-fund statements are read in memory to extract the rows you choose. We do not keep the file or its password."
4. "Our service providers process data for us: [Vercel Inc. (hosting, USA)], [Neon, Inc. (database, US East)], [Google LLC (sign-in)]. Your data is therefore stored and processed outside India."
5. "When you delete a holding it stays recoverable for 30 days and is then permanently erased. When you delete your account we erase your data within [x] days, except [records we must keep by law] and backups, which expire within [y] days."
6. "To access, correct or erase your data, withdraw consent, or nominate someone, use [Settings > Your data] or email [grievance email]. We reply within [7] days and resolve within [15] days."

### 5.2 Terms of Service (`/terms`)
**Outline:** acceptance and eligibility (18+, Indian resident use) · the service and free/paid plans · account and security · your data and licence to us (limited, to run the service) · acceptable use · accuracy of data and third-party sources (AMFI, NSE/BSE, IBJA, NPS Trust) · no advice (link to Disclaimer) · availability and changes · suspension/termination and deletion · IP · liability limit and indemnity · governing law, courts [city], dispute process · grievance · changes to terms · contact.
**DRAFT clauses:**
1. "You must be 18 or older to use Wealth Tracker."
2. "You are responsible for the accuracy of what you enter. Values, gains, tax figures and projections are calculated from your entries and public data and may be wrong or out of date."
3. "Wealth Tracker is a record-keeping and information tool. It is not investment, tax, legal or accounting advice and the Company is not registered with SEBI as an investment adviser or research analyst."
4. "We may suspend or end accounts that break these terms. You may delete your account at any time from [path]."
5. "To the extent allowed by law, the Company's total liability to you is limited to [amount paid in the last 12 months / INR x]." (lawyer to confirm enforceability)
6. "These terms are governed by Indian law; courts at [city] have jurisdiction, subject to [consumer rights]."

### 5.3 Disclaimer (`/disclaimer`, plus footer and near analytics cards)
**Outline:** not SEBI registered; information only; tax figures are estimates, consult a CA; data sources and delays; no guarantee of accuracy or availability; past performance; no recommendation of any security; AI insights (when live) can be wrong; user is responsible for decisions.
**DRAFT clauses:**
1. "[Company] is not registered with SEBI as an investment adviser, research analyst or stockbroker. Nothing in Wealth Tracker is a recommendation to buy, sell or hold any security."
2. "Tax figures are estimates based on rules we have simplified; they are not tax advice. Check with a chartered accountant."
3. "Prices and NAVs come from [AMFI, NSE, BSE, IBJA, NPS Trust] and may be delayed or incorrect. Check the source before you act."
4. "Insights such as allocation, overlap and loss-harvesting figures describe your data; they do not tell you what to do."
5. "Investments in securities are subject to market risks. Read all scheme-related documents carefully." (standard SEBI-style line; counsel to confirm it fits a non-intermediary)

### 5.4 Grievance Officer and Contact (`/contact`)
**Outline:** officer name [required under SPDI and IT Rules; a named person], designation, postal address, email, response times (acknowledge within 24 h, resolve within 15 days; DPDP wording later), escalation (Data Protection Board for DPDP matters, once operating; Grievance Appellate Committee for IT Rules intermediaries), support email, company details (CIN, registered address).
**DRAFT clauses:**
1. "Grievance Officer: [name], [designation], [email], [address]. Office hours: [..]."
2. "We acknowledge complaints within 24 hours and aim to resolve them within 15 days."
3. "If you are not satisfied you may [approach the Data Protection Board of India / other forum]."
4. "For anything else, write to [support email]."

### 5.5 Account and data deletion (`/delete-account` or Settings)
**Outline:** what is deleted (user, holdings, tokens, login attempts keyed to email), what is kept and why, timeline, backup expiry, how to start (signed-in button plus email route for people who cannot sign in), confirmation email, reversal window (if any), export first.
**DRAFT clauses:**
1. "Deleting your account erases your profile, holdings, transactions and sign-in records. This cannot be undone after [x] days."
2. "Download your data first from [path] (CSV/JSON)."
3. "If you cannot sign in, email [address] from your registered email; we verify and complete deletion within [x] days."
4. "Backups holding your data expire within [y] days and are not restored except for disaster recovery."

### 5.6 Cookies and local storage (inside Privacy Policy)
**DRAFT clauses:** "We use cookies only to keep you signed in and to complete Google sign-in: wt_access, wt_refresh, wt_oauth, wt_auth_error. Your browser also stores your recent searches on your device. We do not use advertising cookies." Add analytics cookies and a consent switch before analytics ship.

### 5.7 Refund & Cancellation and Pricing (before payments)
**Outline:** plan and price in INR including GST, billing cycle, auto-renew, how to cancel, refund window and rule, who pays gateway fees, refund time to source, failed payment handling, price-change notice, contact. **DRAFT:** "You may cancel anytime from [path]; access continues until the end of the paid period." "Refunds: [rule]. Approved refunds go back to the original payment method within [5-7] business days." "Prices include GST and may change with [30] days' notice." Mention of GST invoicing and e-mandate/RBI recurring payment rules for auto-renew is **not researched**; ask counsel or the gateway.

### 5.8 Subprocessors page (or table in the Privacy Policy)
Name, purpose, data, location, link to their policy. Today: Vercel, Neon, Google. Add as adopted: analytics provider, email sender (if any), Razorpay/Stripe, AI model provider (flag whether holdings text is sent).

## 6. DPDP / launch checklist: product changes

| # | Change | Code work? |
|---|---|---|
| 1 | Replace invite-only (`ALLOWED_EMAILS`) with open signup plus email verification (Google path already requires verified email) | Code |
| 2 | Signup: "I am 18+ and agree to the Terms and Privacy Policy" checkbox (unticked); store `consented_at`, `policy_version`, `terms_version` on users; same for Google sign-up (consent step before account creation) | Code + migration |
| 3 | Footer links on all pages including landing: Privacy, Terms, Disclaimer, Contact; landing page must describe the product and link the privacy policy (Google requirement) | Code (web) |
| 4 | Static pages `/privacy`, `/terms`, `/disclaimer`, `/contact`, public (add to `proxy.ts` allowlist) | Code (web) + copy |
| 5 | Self-serve account deletion (hard delete of user and cascaded rows, tokens revoked, `login_attempts` by email removed), with confirm dialog and API-sourced messages; handle backups note | Code |
| 6 | Data export (JSON or CSV of holdings, transactions, SIPs, exits) | Code |
| 7 | Purge `login_attempts` and expired/revoked `refresh_tokens` after a set period (keep logs at least one year where DPDP Rule 8 requires: reconcile with counsel) | Code |
| 8 | Profile: edit name exists; add email change or document the workaround; consent withdrawal path (equals delete or stop processing) | Code |
| 9 | Breach response runbook: detect, contain, notify Board and users, contact list; Neon/Vercel alert settings; incident log | Process (doc) |
| 10 | Grievance mailbox, named officer, ticket log with 24 h / 15 day clocks | Process |
| 11 | Update OAuth consent screen: name, logo, support email, homepage, policy and ToS URLs, authorised domains (verify domain in Search Console), publish to Production, submit brand verification | Ops |
| 12 | Written processor agreements/DPA terms with Vercel, Neon, Google (their standard DPAs); record transfer location | Process |
| 13 | Feedback form (later): consent line, no holdings auto-attached; analytics (later): privacy-first, cookieless or consent-gated | Code later |
| 14 | AI insights (later): state what data leaves our systems, provider, retention, opt-in; filter outputs to information-only | Code later |
| 15 | Payments (later): pricing, refund, contact pages; store only gateway ids, never card data | Code later |
| 16 | Keep a record of notices/consents shown (version, timestamp) so you can prove consent | Code (with #2) |
| 17 | Re-consent flow when policy changes materially | Code later |
| 18 | Review error text to not leak whether an email exists (the login already returns the same 401) | Done |

## 7. Open questions for the lawyer
1. Is the Company a "Data Fiduciary" with any startup or small-entity relaxation under s.17(3) or later notifications? Any notified restrictions on transfers to the US?
2. Current DPDP commencement dates: has the 18-month period been shortened? Confirm Gazette text, and the 13 March 2027 claim for ss.9-10.
3. Are passwords and user-entered holdings "sensitive personal data" under the SPDI Rules for the transition period? Do SPDI rule 5 written consent and rule 4 policy apply now?
4. Are we an "intermediary" for IT Rules 2021 (Grievance Officer duties, GAC)?
5. When would the paid tier or AI insights (tax-loss harvesting, MF overlap, "what to do" text) amount to investment advice or research analysis requiring SEBI registration? Which wordings and which disclaimers does counsel approve? Does a free tier change the "for consideration" analysis?
6. Age gate: is a self-declared 18+ checkbox enough, or must we verify? How to treat existing under-18 sign-ups?
7. Retention: lawful periods for login attempts, logs and backups; erasure on request versus Rule 8 log retention.
8. Backups on Neon: how long, can we erase from them, what to tell users?
9. Required content for Terms: liability cap enforceability, jurisdiction, consumer-protection (E-Commerce Rules 2020 disclosures, if applicable), GST on subscriptions, RBI rules for recurring payments.
10. Named Grievance Officer: must it be an Indian resident employee? Does the founder hold both roles?
11. Do we need a Data Protection Officer or only a contact person (Rule 9) at our size?
12. Cookie/analytics consent standard under DPDP for analytics tools that set identifiers.
13. Company registration details, trade name and trademark for Google brand verification.
