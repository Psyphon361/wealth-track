# Commercialization strategy (decided 2026-11-19)

## The plan
- Register a firm with a generic name (not tied to wealth or any technology). Name: TBD.
- One domain for the firm, one subdomain per product (project1.domain.com, project2.domain.com), plus a homepage that lists all products.
- Launch everything free and open first, to get real-user feedback: missing features, things that do not work as expected, features that were built but are not useful.
- Marketing: word of mouth (friend tells friends). A friend (flatmate) runs the social media accounts (Instagram, Twitter/X). A dedicated social-media agent will draft posts (see below).
- Later, once there are enough users and the product is polished: add a paywall.

## Decisions
1. **Early adopters.** A public-launch date will be set by the owner (TBD). Everyone who signs up before that date is an early adopter: every feature that exists on that date stays free for them. Planned implementation: a `grandfathered_at` timestamp on the user. The heavy analytics are the paid tier for signups after the date. Any new subscription feature built after the cutoff is paid for everyone, early adopters included. The rule must be published in plain words in the terms. Still open: the exact cutoff date, exactly which features are in the paid tier, and whether the grandfathering is lifetime.
2. **Wording.** AI, tax and overlap features are worded as insights and information ("these funds overlap 62%", "these lots have losses"), never as "you should buy or sell X". Reason: personalised investment advice can need SEBI investment-adviser registration. Get a CA or lawyer to check the exact line before building.
3. **Data licences.** Review the terms of every external data source before going public; see docs/launch/data-sources-licenses.md.
4. **Firm name:** TBD.

## Future paid-feature ideas
- Tax optimisation for the financial year, including tax-loss harvesting.
- Mutual fund overlap analysis: look through each fund to its equity holdings (AMFI publishes scheme portfolios monthly), club all funds, show which stocks overlap most, help the user optimise.
- AI-powered insights on top of the above (worded as insights, see decision 2).

## Social media agent (wanted)
A dedicated agent that drafts social posts (Instagram, Twitter/X) and a content calendar. Create it (as `.claude/agents/social-media.md`) once the product name, brand and tone are decided. Guardrails: no promised or implied returns, no buy/sell language, standard disclaimers, no real user data in posts.

## Payments
A payment gateway (Razorpay or Stripe) needs the registered entity, so set it up after the firm is registered.
