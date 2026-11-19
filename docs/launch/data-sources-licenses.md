# Data sources and licences: can we go public and commercial?

> This is research, not legal advice. Have a lawyer check it before launch.
> Researched 2026-11-19. All terms pages were fetched or searched on that date.

## Verdict

- **Safe:** all code libraries (Python and JS). Everything is MIT, BSD, Apache, ISC or similar. There is no GPL or AGPL anywhere. The only copyleft is weak copyleft (psycopg LGPL-3.0, sharp-libvips LGPL-3.0, certifi and lightningcss MPL-2.0), and it is fine used unmodified. The casparser 1.4.1 dependency is MIT and now uses pypdfium2, not the AGPL PyMuPDF.
- **Safe:** reading a user's own CAS PDF (casparser and our MF Central parser), Google Sign-In (after the normal consent-screen setup), the Razorpay IFSC list (MIT), the NPS Trust NAVs (free reuse with credit), and the hand-entered CPI figures.
- **High risk: NSE.** NSE's website terms ban automated or systematic data collection, scraping included. Redistributing NSE data in a product needs a licence from NSE Data & Analytics, and a search shows an EOD capital-market fee of about INR 1,00,000 a year per medium (website and app count separately). We scrape six NSE URLs nightly with a browser User-Agent. That must change before a public or paid launch.
- **High risk: BSE bhavcopy.** We could not open BSE's terms (403). BSE sells redistribution licences for websites and apps, so assume we need one too.
- **High risk: AMFI.** AMFI's terms of use allow only personal, non-commercial use, ban storing "any significant portion" of the site, and require a written agreement for any other use. We store the whole NAV file daily. mfapi.in, and the Nifty 50 benchmark built on fund NAVs, rest on the same AMFI data. Ask AMFI for written permission or use a licensed vendor.
- **High risk: IBJA gold and silver rates.** The ibjarates.com page claims all rights and tells anyone using the rates for valuation or financial products to subscribe to the official IBJA API. We scrape the page and the ibja.co PDFs, and backfilled from Wayback snapshots. Subscribe to IBJA's API, or license through a reseller.
- **Medium risk:** NSDL bond list (about 29.7k rows committed to the repo; terms not reachable), the DICGC insured-bank list (terms not reachable), and the "Nifty 50" name used for the benchmark (trademark and index licensing).
- **Must change before going public:** licence or replace the NSE, BSE, AMFI and IBJA feeds; stop presenting our scraper as a desktop browser; add source credits and disclaimers; publish a privacy policy (Google requires one, and so does Indian data-protection law).

## Source table

Legend: OK = public commercial use is allowed. Sure = how sure we are (F = terms page fetched, S = search snippets only, N = terms not reachable or not found).

| Source | What we use it for (code) | How we get it | Terms found | OK? | Risk | Paid or licensed alternative | Recommendation | Sure |
|---|---|---|---|---|---|---|---|---|
| NSE `EQUITY_L.csv`, `eq_etfseclist.csv`, `DEBT.csv`, UDiFF CM bhavcopy zip | Stock and bond masters, nightly close prices, 12-month price history (`market_files.py`, `stock_master.py`, `stock_prices.py`, `stock_history.py`, `bond_master.py`) | Nightly scripted download from nsearchives.nseindia.com, browser User-Agent | [nseindia.com/static/nse-terms-of-use](https://www.nseindia.com/static/nse-terms-of-use): bans systematic or automated data collection. [NSE EOD tariff (Apr 2026)](https://nsearchives.nseindia.com//web/mediaattachment/2026-04/Download_End_of_the_Day_Data_Tariff_20260424120810.pdf): fees per medium, and written consent needed to pass EOD data on. robots.txt allows `/`. | No | High | NSE Data & Analytics EOD licence (about INR 1,00,000 a year per medium, from a search snippet); or a licensed data vendor (ask for a quote) | Get a licence, or buy from an NSE-licensed vendor whose contract allows display to end users | S |
| NSE JSON APIs: `/api/sovereign-gold-bonds`, `/api/liveBonds-traded-on-cm` | SGB issue prices, bond ratings (`market_files.py`, `bond_master.py`) | Scripted calls to NSE's internal website APIs | Same NSE terms; these are website endpoints, not a published API | No | High | As above | Drop this, or cover it under the NSE licence. Both feeds are optional in the code, so they are easy to drop. | S |
| BSE UDiFF bhavcopy | Stock master (SME/BSE-only stocks), fallback close prices (`market_files.py`, `stock_history.py`) | Scripted download with a browser User-Agent and a BSE Referer header | Terms page returned 403. [BSE pricing sheet](https://bseindia.com/downloads1/Information_Products_Pricing_Sheet_Equity_October_1_2024.pdf) (search snippet) lists a redistribution licence for websites and apps showing delayed data. | Unclear (likely No) | High | BSE information-products redistribution licence (fee not found) | Ask BSE, or replace it with the licensed vendor feed | N/S |
| AMFI `NAVAll.txt` and scheme master (`DownloadSchemeData_Po.aspx`) | MF master, latest NAV, SIP posting, valuation (`amfi.py`) | Daily scripted download, browser User-Agent | [amfiindia.com/terms-of-use](https://www.amfiindia.com/terms-of-use): personal, non-commercial use only; no storing a significant portion; other uses need a written agreement. robots.txt does not block these paths. | No (as written) | High | Written permission from AMFI (contact@amfiindia.com); or a licensed MF data vendor (for example Accord Fintech, CMOTS, Morningstar or Value Research; ask for quotes, unverified) | Ask AMFI in writing first. NAVs are published under a SEBI rule, so permission may be obtainable. | F |
| mfapi.in NAV history | 10-year NAV history, SIP NAV on a date, benchmark replay (`nav_history.py`, `analytics_benchmark.py`) | JSON API, browser User-Agent | [mfapi.in](https://www.mfapi.in/): "100% free" with no rate limit, but the Terms link gave a 404; no licence or commercial-use statement. Its data comes from AMFI. | Unclear | High | Same as AMFI; or build our own history from the AMFI daily file once licensed | Don't depend on it for a paid product: there is no SLA and no licence, and the upstream data is AMFI's | F (no terms exist) |
| Nifty 50 benchmark (UTI Nifty 50 Index Fund NAV, scheme 120716) | Returns comparison (`analytics_benchmark.py`) | Fund NAV via mfapi.in, not index data | Inherits the AMFI and mfapi risk. [niftyindices.com terms](https://niftyindices.com/terms-of-use) (search snippet): using index data needs a licence. We use the fund's NAV, not index values, but the UI shows the "Nifty 50" name. | Unclear | Med | NSE Indices licence if we show index values | Label it as "UTI Nifty 50 Index Fund" and ask a lawyer whether naming the index is fine | S |
| IBJA rates (`ibjarates.com`, current) | Gold and silver rate per gram, valuation, gold form auto-fill (`gold_rates.py`) | Scrapes the HTML page, browser User-Agent | [ibjarates.com](https://ibjarates.com/): © IBJA, all rights reserved; anyone using the rates for valuation or financial products should subscribe via the official IBJA API. No robots.txt (404). | No | High | IBJA official API (cost: ask IBJA); resellers such as Surepass (quote on request) | Subscribe to IBJA's API before launch, or show user-entered rates only | F |
| IBJA daily PDFs (`ibja.co/Upload/`) | Rate history from May 2022 (`gold_history.py`) | Bulk PDF download | Same IBJA owner; ibja.co terms not checked separately | No | High | Historical data from IBJA under the API subscription | Include history in the IBJA licence request | N |
| Wayback Machine snapshot of ibjarates.com | Rate history 2014-2018 (`gold_history.py`) | One-time fetch from web.archive.org | archive.org terms could not be fetched. The rights in the content stay with IBJA, not the Archive. | No | Med | As above | Treat it as IBJA data; delete it or license it | N |
| NPS Trust NAV files (`nav-report-excel`, `scheme-wise-nav-report-excel`) | NPS master, latest NAV, history backfill (`nps.py`) | Scripted Excel/TSV download, browser User-Agent | [npstrust.org.in/copyright-policy](https://npstrust.org.in/copyright-policy): material may be reproduced free of charge if it is accurate, not misleading, and the source is credited. robots.txt gave a 403. | Yes (with credit) | Low | Not needed | Add "Source: NPS Trust" wherever NPS NAVs show; send an honest User-Agent | F |
| Razorpay IFSC (`banks.json`, `banknames.json`, GitHub release) | FD/RD bank list (`fd_issuers.py`) | GitHub download | [LICENSE](https://raw.githubusercontent.com/razorpay/ifsc/master/LICENSE): MIT | Yes | Low | n/a | Keep the MIT notice. The data comes from RBI. | F |
| DICGC insured-banks list (xlsx) | "Deposit insured" flag, bank-safety card (`fd_issuers.py`) | Scripted download | dicgc.org.in could not be reached by our fetch tool. Indian government sites often use a "reproduce free with credit" policy, but we did not see DICGC's. | Unclear (likely OK) | Med | n/a | Check DICGC's copyright policy by hand; credit the source | N |
| NSDL "List of Securities" export (`api/data/nsdl_securities.csv`, about 29.7k rows) | Bond master details (coupon, rating, frequency) (`bond_master.py`, `jobs/nsdl_convert.py`) | Manual export, converted and committed to the repo | nsdl.com terms could not be fetched; no India Bond Info reuse terms found | Unclear | Med | NSDL data licence, or bond data from the NSE licence or a vendor | Ask NSDL; until then, don't show NSDL-only fields as "official" | N |
| Seed sources for `sgb_tranches.csv`, `tax_free_bonds.csv`, `fd_issuers_nbfc_hfc.csv`: RBI and NHB notices, Wikipedia (CC BY-SA), retailbonds.in, bankzop.com, OpenFIGI, sgb.vercel.app, news articles | Hand-built seed facts (ISIN, dates, coupons, issuer names) | Researched by hand, stored as facts in the CSVs | Not checked one by one. Bare facts are generally not copyrightable; the RBI and NHB items are public notices. | Probably yes | Low | n/a | Keep them as facts; drop the copied long names from third-party sites; credit RBI | N |
| CPI India (`api/data/cpi_india.csv`) | Inflation benchmark (`analytics_benchmark.py`) | Hand-entered yearly figures (MOSPI/RBI) | Not checked; these are government statistics | Yes (likely) | Low | n/a | Credit MOSPI | N |
| Google Sign-In (OAuth, JWKS) | Login (`google_auth.py`, `web/app/auth/google/*`) | Official OAuth API | [Google verification docs](https://support.google.com/cloud/answer/13464321) (search): openid, email and profile are non-sensitive scopes; brand verification is needed to show our app name and logo | Yes | Low | n/a | Before launch: privacy policy and terms URLs, verified domain, brand verification | S |
| casparser 1.4.1 (+ casparser-isin) | Parse CAMS/KFintech CAS PDFs (`cas_import.py`) | PyPI library | [PyPI](https://pypi.org/pypi/casparser/1.4.1/json): MIT; depends on pypdfium2 (BSD/Apache) | Yes | Low | n/a | Keep MIT notices. Pin the version; older versions used AGPL PyMuPDF. | F |
| MF Central "Detailed CAS" format | Our own parser (`mfcentral_cas.py`) | User uploads their own statement | Our code; the user's own data | Yes | Low | n/a | State in the privacy policy that PDFs and passwords are not stored (already true) | F (code) |
| Python dependencies (about 55 packages) | API | pip | Checked installed metadata: MIT/BSD/Apache, plus psycopg LGPL-3.0, certifi MPL-2.0, hypothesis MPL-2.0 (dev only) | Yes | Low | n/a | Fine for closed-source SaaS; don't modify the LGPL/MPL code (or publish changes if we do) | F |
| JS dependencies (about 690 packages in node_modules) | Web | npm | 591 MIT, 42 ISC, 27 Apache, BSD, BlueOak; unusual: sharp-libvips LGPL-3.0, lightningcss and axe-core MPL-2.0, one CC-BY-4.0 (build-time data) | Yes | Low | n/a | No GPL/AGPL; keep a third-party notices page | F |

## High and medium risks: evidence and what to do

### NSE (High)
- **Evidence:** NSE's terms of use (search snippet, the page timed out for us) prohibit any systematic or automated collection, including scraping, data mining and data extraction. NSE Data & Analytics' EOD tariff (Apr 2026) charges per medium, with website and app counted separately, and requires written consent before EOD data goes to anyone else. robots.txt (nseindia.in, which nseindia.com redirects to) does not block the paths. Robots rules don't override the terms.
- **Our exposure:** we download four files and two JSON endpoints daily, send a Chrome User-Agent, show the closes to users and store history.
- **Do:** (1) Ask NSE Data & Analytics for the EOD capital-market licence (website + app) for a display product. (2) Or buy EOD prices from a vendor already licensed by NSE whose contract allows display to our users. (3) Drop the SGB and ratings JSON calls unless they are covered. (4) Stop sending a browser User-Agent; identify ourselves.

### BSE (High)
- **Evidence:** the terms page gave a 403. A search found BSE's information-products pricing sheet listing a redistribution licence for open websites and mobile apps.
- **Do:** ask BSE for the EOD redistribution terms, or drop BSE and take it from the same licensed vendor. The code already treats BSE as optional.

### AMFI, mfapi.in and the benchmark (High)
- **Evidence:** AMFI's terms (fetched) allow only personal, non-commercial use, forbid storing a significant portion of the site, and require a prior written agreement for anything else. They don't mention bots. robots.txt only blocks admin, login and search. AMFI also disclaims accuracy. mfapi.in has no terms page (404) and passes on AMFI data.
- **Context:** fund houses must publish NAVs on AMFI under SEBI rules, and many Indian apps use them. That makes permission plausible, but it is not a licence.
- **Do:** email AMFI asking for written permission to download NAVAll and the scheme master daily and show NAVs in a commercial app, with credit. If they refuse or don't answer, license MF data from a vendor. Replace mfapi.in with our own stored history from the licensed source. Rename the benchmark label to the fund's name.

### IBJA gold and silver (High)
- **Evidence:** the ibjarates.com page (fetched) says © IBJA, all rights reserved; uses beyond fair use need the owner's permission; and anyone using the rates for valuation, pricing or financial products should subscribe through the official IBJA API. Valuing users' gold is exactly that use.
- **Do:** contact IBJA (the email address is on the site) for an API subscription that covers latest and historical rates and display to end users. Until then, either let users enter the rate themselves or show the value as an estimate without naming IBJA. Delete or license the Wayback and ibja.co history.

### NSDL bond list (Medium)
- **Evidence:** none found; nsdl.com could not be fetched. We committed a full export (about 29.7k rows) to the repo.
- **Do:** ask NSDL whether we may reuse the List of Securities in a commercial app. If not, take bond reference data from the NSE licence or a vendor and remove the CSV.

### DICGC list (Medium, likely fine)
- **Evidence:** the site could not be reached by our tool.
- **Do:** read the DICGC copyright policy by hand. Most Indian government sites allow free reproduction with credit.

### "Nifty 50" name and the Wayback history (Medium)
- Covered above: use the fund name, treat the Wayback data as IBJA's.

## Questions to ask a lawyer or the provider

1. **NSE Data & Analytics:** which licence covers showing daily closes (not real-time) of a user's own holdings inside a subscription app? What does it cost for web + mobile, and does a free tier change it?
2. **BSE:** same question for the BSE UDiFF bhavcopy.
3. **AMFI:** may a company store NAVAll.txt and the scheme master daily and show NAVs to app users, free and paid, with credit? Do they want an agreement?
4. **IBJA:** price and terms of the official API for valuing users' gold and silver holdings, including history from 2014. Is display of the rate name "IBJA" allowed?
5. **NSDL:** may we reuse the India Bond Info "List of Securities" export in a commercial app?
6. **Lawyer:** do website terms (browse-wrap) bind an automated downloader that never clicked "accept", under Indian law? Does that change once we are a registered company charging users?
7. **Lawyer:** are facts like NAVs and closing prices protected in India (copyright in the compilation, database rights, contract), and does the free vs paid tier matter?
8. **Lawyer:** may we name "Nifty 50" in a benchmark label without an NSE Indices licence (nominative use)?
9. **Lawyer:** does showing values, XIRR, tax estimates and "harvest" suggestions need SEBI investment-adviser or research-analyst registration? This is outside this file's scope but a launch blocker.
10. **Lawyer:** what must the privacy policy cover under the Digital Personal Data Protection Act 2023 (financial data, CAS uploads, Google login)?

## How sure we are

- **Fetched the terms or licence itself:** AMFI terms of use and robots.txt; the ibjarates.com page (its disclaimer and terms are popups on the page); NPS Trust copyright policy; Razorpay IFSC LICENSE; casparser on PyPI; the mfapi.in home page (its terms link is a 404); nseindia.in robots.txt; installed Python and JS package metadata.
- **Search snippets only (the page itself timed out or was blocked):** NSE terms of use, NSE EOD tariff and fee, Nifty Indices terms, BSE pricing sheet, Google OAuth verification rules, the IBJA resellers.
- **Could not reach or find:** BSE terms (403), DICGC (blocked), NSDL terms (blocked), archive.org terms (network error), NPS and ibjarates robots.txt, mfapi.in terms (404), the seed-source sites (not checked).
- **Not verified:** vendor names other than those in search results, and all vendor prices except the NSE EOD figure. Ask each vendor for a written quote and confirm its upstream licence allows display to our users.
