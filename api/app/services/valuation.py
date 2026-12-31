"""Pure valuation helpers. Rates are percent p.a.; deposit and bond year fractions use whole
calendar years from the start plus the remaining days / 365. PF uses actual financial-year days.
XIRR keeps days / 365."""

from collections.abc import Iterable, Mapping
from datetime import date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from dateutil.relativedelta import relativedelta

PERIODS_PER_YEAR = {"monthly": 12, "quarterly": 4, "half_yearly": 2, "yearly": 1}
_CENT = Decimal("0.01")


def _q(value: float | Decimal) -> Decimal:
    return Decimal(str(value)).quantize(_CENT, rounding=ROUND_HALF_UP)


def _effective_days(start: date, end: date) -> int:
    """365 per whole calendar year from start, plus the days left after the last anniversary.

    A 29 Feb start has its anniversary clamped to 28 Feb in a non-leap year. End before start
    gives 0. A span with no leap day gives the plain day count.
    """
    if end <= start:
        return 0
    years = end.year - start.year
    while years > 0 and start + relativedelta(years=years) > end:
        years -= 1
    anchor = start + relativedelta(years=years)
    return years * 365 + (end - anchor).days


def _year_fraction(start: date, end: date) -> float:
    return _effective_days(start, end) / 365


def _grow(amount: Decimal, rate_pct: Decimal, compounding: str, t: float) -> float:
    p = float(amount)
    r = float(rate_pct) / 100
    if compounding == "simple":
        return p * (1 + r * t)
    n = PERIODS_PER_YEAR[compounding]
    return p * (1 + r / n) ** (n * t)


def _maturity(obj: Any) -> date:
    return (
        obj.start_date
        + relativedelta(years=obj.tenure_years, months=obj.tenure_months)
        + timedelta(days=obj.tenure_days)
    )


def _result(
    invested: float | Decimal,
    current: float | Decimal,
    maturity_date: date | None = None,
    status: str = "active",
    gain: Decimal | None = None,
) -> dict[str, Any]:
    invested_d = _q(invested)
    current_d = _q(current)
    if gain is None:
        gain = current_d - invested_d
    gain_pct = _q(gain / invested_d * 100) if invested_d else Decimal("0.00")
    out: dict[str, Any] = {
        "invested": invested_d,
        "current_value": current_d,
        "gain": gain,
        "gain_pct": gain_pct,
    }
    if maturity_date is not None:
        out["maturity_date"] = maturity_date
    out["status"] = status
    return out


def _status(today: date, maturity: date) -> str:
    return "matured" if today >= maturity else "active"


def value_fd(fd: Any, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    maturity = _maturity(fd)
    if fd.payout_type == "payout":
        return _value_payout_fd(fd, today, maturity)
    t = _year_fraction(fd.start_date, min(today, maturity))
    current = _grow(fd.principal, fd.rate, fd.compounding, t)
    return _result(fd.principal, current, maturity, _status(today, maturity))


def payout_periods(
    start_date: date, compounding: str, today: date, maturity: date
) -> tuple[int, date, list[date]]:
    """Completed payout periods of a payout FD up to min(today, maturity): (count, end date of
    the last one, every period end date)."""
    step = 12 // PERIODS_PER_YEAR[compounding]
    end = min(today, maturity)
    completed = 0
    last_end = start_date
    ends: list[date] = []
    while True:
        period_end = start_date + relativedelta(months=step * (completed + 1))
        if period_end > end:
            break
        completed += 1
        last_end = period_end
        ends.append(period_end)
    return completed, last_end, ends


def payout_fd_flows(
    start_date: date,
    compounding: str,
    rate: Decimal | float,
    principal: Decimal | float,
    today: date,
    maturity: date,
) -> list[tuple[date, float]]:
    """Interest paid out so far by a payout FD, as (date, amount): one per completed period, plus
    the final part-period at maturity. Same schedule as `_value_payout_fd`."""
    periods = PERIODS_PER_YEAR[compounding]
    annual = float(principal) * float(rate) / 100
    completed, last_end, ends = payout_periods(start_date, compounding, today, maturity)
    out = [(d, annual / periods) for d in ends]
    if today >= maturity:
        out.append((maturity, annual * _year_fraction(last_end, maturity)))
    return out


def _value_payout_fd(fd: Any, today: date, maturity: date) -> dict[str, Any]:
    periods = PERIODS_PER_YEAR[fd.compounding]
    principal = float(fd.principal)
    annual = principal * float(fd.rate) / 100
    completed, last_end, _ = payout_periods(fd.start_date, fd.compounding, today, maturity)
    interest = annual / periods * completed
    if today >= maturity:
        interest += annual * _year_fraction(last_end, maturity)
    received = _q(interest)
    out = _result(
        fd.principal,
        fd.principal,
        maturity,
        _status(today, maturity),
        gain=received,
    )
    out["interest_received"] = received
    return out


def rd_position(rd: Any, at: date) -> tuple[int, float]:
    """(instalments paid, their grown value) of an RD as of `at`: each instalment on or before
    `at` (and before maturity) grown to min(at, maturity)."""
    maturity = _maturity(rd)
    end = min(at, maturity)
    count = 0
    current = 0.0
    k = 0
    while True:
        d = rd.start_date + relativedelta(months=k)
        if d >= maturity or d > at:
            break
        count += 1
        current += _grow(
            rd.monthly_instalment, rd.rate, rd.compounding, _year_fraction(d, end)
        )
        k += 1
    return count, current


def value_rd(rd: Any, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    maturity = _maturity(rd)
    count, current = rd_position(rd, today)
    invested = count * Decimal(rd.monthly_instalment)
    return _result(invested, current, maturity, _status(today, maturity))


def value_bond(bond: Any, today: date | None = None) -> dict[str, Any]:
    today = today or date.today()
    invested = Decimal(bond.invested_amount)
    t = _year_fraction(bond.purchase_date, min(today, bond.maturity_date))
    current = float(invested) * (1 + float(bond.ytm) / 100) ** t
    return _result(
        invested, current, bond.maturity_date, _status(today, bond.maturity_date)
    )


def value_gold(
    gold: Any,
    today: date | None = None,
    *,
    rate: Decimal | None = None,
    rate_date: date | None = None,
) -> dict[str, Any]:
    """Current value is weight x IBJA rate per gram for its metal and purity (gold or silver); no rate means invested."""
    today = today or date.today()
    invested = Decimal(gold.invested_amount)
    if rate is None:
        out = _result(invested, invested)
        out["rate_per_gram"] = None
        out["rate_date"] = None
    else:
        out = _result(invested, Decimal(gold.weight_grams) * Decimal(rate))
        out["rate_per_gram"] = _q(Decimal(rate))
        out["rate_date"] = rate_date
    pct = xirr([(gold.purchase_date, -invested), (today, out["current_value"])])
    out["xirr"] = float(_q(pct * 100)) + 0.0 if pct is not None else None
    return out


def value_cash(cash: Any, today: date | None = None) -> dict[str, Any]:
    """A balance is worth itself: invested = current, no gain, no XIRR, always active."""
    out = _result(Decimal(cash.balance), Decimal(cash.balance))
    out["xirr"] = None
    return out


def value_other(other: Any, today: date | None = None) -> dict[str, Any]:
    """A hand-entered value: current = current_value; gain only when invested_amount is set."""
    current = Decimal(other.current_value)
    if other.invested_amount is None:
        out = _result(current, current)
        out["gain"] = None
        out["gain_pct"] = None
    else:
        out = _result(Decimal(other.invested_amount), current)
    out["xirr"] = None
    return out


def _ppf_maturity(opened_on: date) -> date:
    """A PPF matures 15 financial years after the one it was opened in (FY ends 31 Mar)."""
    fy_end_year = opened_on.year + 1 if opened_on.month >= 4 else opened_on.year
    return date(fy_end_year + 15, 4, 1)


def pf_contribution_dates(start_date: date, end_date: date) -> list[date]:
    """Monthly contributions land on the first of each month in (start_date, end_date]."""
    if end_date <= start_date:
        return []
    months = (end_date.year - start_date.year) * 12 + end_date.month - start_date.month
    first = start_date.replace(day=1)
    return [first + relativedelta(months=n) for n in range(1, months + 1)]


def pf_accrual(
    balance: Decimal,
    rate: Decimal,
    balance_date: date,
    as_of: date,
    monthly_contribution: Decimal | None = None,
) -> tuple[Decimal, Decimal, int]:
    """Interest, contributions and contribution count since the snapshot, with interest
    credited to principal each 31 March and simple actual-day accrual within each FY."""
    if as_of <= balance_date:
        return Decimal("0.00"), Decimal("0.00"), 0

    principal = Decimal(balance)
    rate_dec = Decimal(rate)
    monthly = Decimal(monthly_contribution) if monthly_contribution is not None else None
    total_accrued = Decimal("0.00")
    total_added = Decimal("0.00")
    total_months = 0
    seg_start = balance_date
    while seg_start < as_of:
        fy_end_year = seg_start.year + 1 if (seg_start.month, seg_start.day) >= (3, 31) else seg_start.year
        fy_end = date(fy_end_year, 3, 31)
        prev_fy_end = date(fy_end_year - 1, 3, 31)
        fy_days = (fy_end - prev_fy_end).days
        seg_end = min(as_of, fy_end)
        seg_deposits = pf_contribution_dates(seg_start, seg_end) if monthly is not None else []
        seg_added = Decimal("0.00")
        weighted_days = principal * (seg_end - seg_start).days
        if monthly is not None:
            seg_added = (monthly * len(seg_deposits)).quantize(_CENT, rounding=ROUND_HALF_UP)
            weighted_days += sum(monthly * (seg_end - d).days for d in seg_deposits)
        seg_interest = (weighted_days * rate_dec / 100 / fy_days).quantize(
            _CENT, rounding=ROUND_HALF_UP
        )
        total_accrued += seg_interest
        total_added += seg_added
        total_months += len(seg_deposits)
        if seg_end == fy_end:
            principal += seg_added + seg_interest
        seg_start = seg_end
    return total_accrued, total_added, total_months


def pf_fy_interest(
    balance: Decimal,
    rate: Decimal,
    balance_date: date,
    monthly_contribution: Decimal | None,
    a: date,
    b: date,
) -> Decimal:
    """Interest in (a, b] where a is the prior 31 March and b is capped at the FY end."""
    fy_end = date(a.year + 1, 3, 31)
    b = min(b, fy_end)
    win_start = max(a, balance_date)
    if b <= win_start:
        return Decimal("0.00")

    opening_principal = Decimal(balance)
    if balance_date < a:
        prior_accrued, prior_added, _ = pf_accrual(
            balance, rate, balance_date, a, monthly_contribution
        )
        opening_principal += prior_added + prior_accrued

    fy_days = (fy_end - a).days
    monthly = Decimal(monthly_contribution) if monthly_contribution is not None else None
    weighted_days = opening_principal * (b - win_start).days
    if monthly is not None:
        seg_deposits = pf_contribution_dates(win_start, b)
        weighted_days += sum(monthly * (b - d).days for d in seg_deposits)
    return (weighted_days * Decimal(rate) / 100 / fy_days).quantize(
        _CENT, rounding=ROUND_HALF_UP
    )


def value_pf(pf: Any, today: date | None = None) -> dict[str, Any]:
    """Balance plus recurring contributions and FY-compounded interest since balance_date."""
    today = today or date.today()
    balance = Decimal(pf.balance)
    monthly = getattr(pf, "monthly_contribution", None)
    active_monthly = (
        Decimal(monthly) if monthly is not None and pf.kind in ("epf", "vpf") else None
    )
    accrued, added_contributions, added_months = pf_accrual(
        balance, Decimal(pf.interest_rate), pf.balance_date, today, active_monthly
    )
    current = balance + added_contributions + accrued
    invested = (
        Decimal(pf.contributed) + added_contributions if pf.contributed is not None else current
    )
    maturity = _ppf_maturity(pf.opened_on) if pf.kind == "ppf" and pf.opened_on else None
    # A PPF is extended in 5-year blocks after maturity and keeps earning: never "matured".
    extended_until = None
    if maturity is not None and today >= maturity:
        n = 1
        while maturity + relativedelta(years=5 * n) <= today:
            n += 1
        extended_until = maturity + relativedelta(years=5 * n)
    out = _result(invested, current, maturity, "active")
    out["xirr"] = None
    out["accrued_interest"] = accrued
    out["added_contributions"] = added_contributions
    out["added_months"] = added_months
    out["maturity_date"] = maturity
    out["extended_until"] = extended_until
    return out


def value_stock(
    stock: Any, today: date | None = None, *, price: Decimal | None = None
) -> dict[str, Any]:
    """Current value is quantity x last price when a price is known, else the invested amount."""
    invested = stock.quantity * Decimal(stock.avg_buy_price)
    if price is None:
        return _result(invested, invested)
    return _result(invested, stock.quantity * Decimal(price))


def value_mf(
    mf: Any,
    today: date | None = None,
    *,
    nav: Decimal | None = None,
    nav_date: date | None = None,
    prev_nav: Decimal | None = None,
    prev_nav_date: date | None = None,
) -> dict[str, Any]:
    """Value at the latest NAV when the holding has a scheme and a NAV is known."""
    invested = Decimal(mf.invested_amount)
    if mf.scheme_code is not None and nav is not None:
        out = _result(invested, Decimal(mf.units) * Decimal(nav))
        out["nav"] = Decimal(nav).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
        out["nav_date"] = nav_date
        out.update(_mf_day_change(Decimal(mf.units), nav, prev_nav, prev_nav_date))
        return out
    out = _result(invested, invested)
    out["nav"] = None
    out["nav_date"] = None
    out.update(_mf_day_change(Decimal(mf.units), None, None, None))
    return out


def value_nps(
    nps: Any,
    today: date | None = None,
    *,
    nav: Decimal | None = None,
    nav_date: date | None = None,
    prev_nav: Decimal | None = None,
    prev_nav_date: date | None = None,
) -> dict[str, Any]:
    """Units x latest NAV; invested = contributed; no NAV means valued at contributed. No XIRR."""
    contributed = Decimal(nps.contributed)
    if nav is not None:
        out = _result(contributed, Decimal(nps.units) * Decimal(nav))
        out["nav"] = Decimal(nav).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
        out["nav_date"] = nav_date
        out.update(_mf_day_change(Decimal(nps.units), nav, prev_nav, prev_nav_date))
        return out
    out = _result(contributed, contributed)
    out["nav"] = None
    out["nav_date"] = None
    out.update(_mf_day_change(Decimal(nps.units), None, None, None))
    return out


def _mf_day_change(
    units: Decimal, nav: Decimal | None, prev_nav: Decimal | None, prev_nav_date: date | None
) -> dict[str, Any]:
    """1-day change in INR and % between the latest NAV and the previous one."""
    out: dict[str, Any] = {
        "prev_nav": None,
        "prev_nav_date": None,
        "day_change": None,
        "day_change_pct": None,
    }
    if prev_nav is None:
        return out
    out["prev_nav"] = Decimal(prev_nav).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
    out["prev_nav_date"] = prev_nav_date
    if nav is not None and Decimal(prev_nav) > 0:
        out["day_change"] = _q(units * (Decimal(nav) - Decimal(prev_nav)))
        out["day_change_pct"] = _q((Decimal(nav) / Decimal(prev_nav) - 1) * 100)
    return out


def aggregate(results: Iterable[Mapping[str, Any]]) -> dict[str, Decimal]:
    """Sum invested/current_value/gain over computed results; gain_pct derived.

    gain_base is the invested of only those results that have a gain; gain_pct divides by it,
    so "Other" holdings without an invested amount do not dilute the percentage.
    """
    invested = Decimal("0.00")
    current = Decimal("0.00")
    gain = Decimal("0.00")
    gain_base = Decimal("0.00")
    for r in results:
        invested += r["invested"]
        current += r["current_value"]
        if r["gain"] is not None:  # "Other" holdings without an invested amount have no gain
            gain += r["gain"]
            gain_base += r["invested"]
    gain_pct = _q(gain / gain_base * 100) if gain_base else Decimal("0.00")
    return {
        "invested": _q(invested),
        "current_value": _q(current),
        "gain": _q(gain),
        "gain_pct": gain_pct,
        "gain_base": _q(gain_base),
    }


def _dec(value: Any) -> Decimal:
    return Decimal(str(value))


def _iso_date(value: Any) -> date | None:
    """A date, or the date part of an ISO date / timestamp string; None when empty."""
    if not value:
        return None
    if isinstance(value, str):
        return date.fromisoformat(value[:10])
    return _as_date(value)


def _item_day_change(
    slug: str, item: Mapping[str, Any], prev_rates: Mapping[tuple[str, str], tuple[date, Decimal]]
) -> tuple[Decimal | None, date | None]:
    """(1-day change in INR, date of the price/NAV/rate) for one valued item; None if unknown."""
    if slug in ("mf", "nps"):
        change = item.get("day_change")
        return (None, None) if change is None else (_dec(change), _iso_date(item.get("nav_date")))
    if slug == "stock":
        price, prev_close = item.get("price"), item.get("prev_close")
        if price is None or prev_close is None:
            return None, None
        change = _dec(item["quantity"]) * (_dec(price) - _dec(prev_close))
        return change, _iso_date(item.get("price_time"))
    if slug == "gold":
        rate, rate_date = item.get("rate_per_gram"), _iso_date(item.get("rate_date"))
        prev = prev_rates.get((item["metal"], item["purity"]))
        if rate is None or rate_date is None or prev is None or prev[0] >= rate_date:
            return None, None
        return _dec(item["weight_grams"]) * (_dec(rate) - prev[1]), rate_date
    return None, None  # FD, RD, bond, cash, EPF/PPF and Other have no daily market price


def portfolio_day_change(
    groups: Iterable[Mapping[str, Any]],
    prev_rates: Mapping[tuple[str, str], tuple[date, Decimal]],
    total_current: Decimal,
) -> tuple[Decimal | None, Decimal | None, date | None]:
    """(day_change, day_change_pct, as_of) over the active holdings of the given groups.

    Groups are the portfolio groups (`type` + valued `items`). MF and NPS use the item's own
    `day_change`; stocks use quantity x (price - prev_close); gold and silver use weight x
    (latest rate - previous rate from `prev_rates`, keyed by (metal, purity)). Everything else
    contributes nothing. The change is None, never 0, when no holding had a real figure.
    The % is against the whole portfolio: change / (total_current - change); None when that
    denominator is not positive.
    """
    total: Decimal | None = None
    as_of: date | None = None
    for group in groups:
        for item in group["items"]:
            if item.get("status") != "active":
                continue
            change, when = _item_day_change(group["type"], item, prev_rates)
            if change is None:
                continue
            total = change if total is None else total + change
            if when is not None and (as_of is None or when > as_of):
                as_of = when
    if total is None:
        return None, None, None
    change = _q(total)
    base = Decimal(total_current) - change
    pct = _q(change / base * 100) if base > 0 else None
    return change, pct, as_of


def day_change_by_type(
    groups: Iterable[Mapping[str, Any]],
    prev_rates: Mapping[tuple[str, str], tuple[date, Decimal]],
) -> dict[str, Decimal]:
    """Per-type 1-day change (rounded to 2 dp) over active holdings, same per-item rule as
    `portfolio_day_change`. A type with no real figure is absent from the result (never 0)."""
    sums: dict[str, Decimal] = {}
    for group in groups:
        for item in group["items"]:
            if item.get("status") != "active":
                continue
            change, _ = _item_day_change(group["type"], item, prev_rates)
            if change is not None:
                sums[group["type"]] = sums.get(group["type"], Decimal("0")) + change
    return {slug: _q(total) for slug, total in sums.items()}


_XIRR_LOW = -0.9999
_XIRR_HIGH = 100.0  # +10000 %


def xirr(flows: list[tuple[date, Decimal]]) -> Decimal | None:
    """Annualised return (a fraction, e.g. 0.1842) for dated cash flows, Actual/365.

    Negative amounts are money out, positive money in. Newton's method with a bisection
    fallback; None when there are fewer than 2 flows, no sign change, a single date or no
    convergence.
    """
    if len(flows) < 2:
        return None
    amounts = [float(a) for _, a in flows]
    if not (any(a < 0 for a in amounts) and any(a > 0 for a in amounts)):
        return None
    first = min(d for d, _ in flows)
    years = [(d - first).days / 365 for d, _ in flows]
    if max(years) == 0:
        return None

    def npv(rate: float) -> float:
        return sum(a / (1 + rate) ** t for a, t in zip(amounts, years))

    def slope(rate: float) -> float:
        return sum(-t * a / (1 + rate) ** (t + 1) for a, t in zip(amounts, years))

    rate = 0.1
    for _ in range(50):
        try:
            value, d = npv(rate), slope(rate)
        except (OverflowError, ZeroDivisionError):
            break
        if abs(value) < 1e-9:
            return Decimal(str(rate))
        if d == 0:
            break
        nxt = rate - value / d
        if not _XIRR_LOW < nxt < _XIRR_HIGH:
            break
        if abs(nxt - rate) < 1e-12:
            return Decimal(str(nxt))
        rate = nxt

    low, high = _XIRR_LOW, _XIRR_HIGH
    try:
        f_low, f_high = npv(low), npv(high)
    except (OverflowError, ZeroDivisionError):
        return None
    if f_low * f_high > 0:
        return None
    for _ in range(200):
        mid = (low + high) / 2
        f_mid = npv(mid)
        if abs(f_mid) < 1e-9 or (high - low) < 1e-12:
            return Decimal(str(mid))
        if f_low * f_mid < 0:
            high = mid
        else:
            low, f_low = mid, f_mid
    return None


def _as_date(value: date | datetime | str) -> date:
    """Accept a date, a datetime (its date part) or an ISO "YYYY-MM-DD" string."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(value)


def mf_xirr(
    units: Decimal,
    invested: Decimal,
    purchase_date: date | str,
    current_value: Decimal,
    transactions: list[Any],
    as_of: date | str,
) -> tuple[Decimal | None, str | None, int]:
    """(xirr %, basis, transactions used) for a mutual fund holding.

    Uses the stored transactions when their net units match the holding, else treats the
    invested amount as one purchase on the purchase date. Dates may be dates, datetimes or
    ISO strings.
    """
    current = Decimal(current_value)
    as_of = _as_date(as_of)
    purchase_date = _as_date(purchase_date)
    if transactions:
        net = sum(
            (Decimal(t.units) if t.kind == "purchase" else -Decimal(t.units) for t in transactions),
            Decimal(0),
        )
        if abs(net - Decimal(units)) <= Decimal("0.01"):
            flows = [
                (
                    _as_date(t.txn_date),
                    -Decimal(t.amount) if t.kind == "purchase" else Decimal(t.amount),
                )
                for t in transactions
            ]
            flows.append((as_of, current))
            rate = xirr(flows)
            if rate is not None:
                return _q(rate * 100), "transactions", len(transactions)
            return None, None, 0
    rate = xirr([(purchase_date, -Decimal(invested)), (as_of, current)])
    if rate is None:
        return None, None, 0
    return _q(rate * 100), "purchase_date", 0
