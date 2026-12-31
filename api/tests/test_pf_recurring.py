"""First-of-month PF contributions, FY interest and snapshot reconciliation."""

from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

import pytest
from sqlalchemy.orm import Session

from app.models import Pf
from app.routers import portfolio
from app.schemas.assets import MAX_MONEY, PF_BACKDATE_RECURRING_ERROR, PF_CONTRIBUTED_MAX_ERROR
from app.services import analytics_tax, networth, valuation
from tests.conftest import make_pf
from tests.test_exits_api import add, asset, errors, group, item
from tests.test_scoping import client, users  # noqa: F401 (fixtures)

D = Decimal


def cents(value):
    return value.quantize(D("0.01"), rounding=ROUND_HALF_UP)


@pytest.mark.parametrize(
    ("start", "end", "expected"),
    [
        (date(2024, 1, 1), date(2024, 1, 31), []),
        (date(2024, 1, 1), date(2024, 2, 1), [date(2024, 2, 1)]),
        (date(2024, 2, 29), date(2024, 3, 1), [date(2024, 3, 1)]),
        (date(2023, 12, 31), date(2024, 3, 31), [date(2024, m, 1) for m in (1, 2, 3)]),
        (date(2024, 3, 1), date(2024, 3, 1), []),
        (date(2024, 3, 1), date(2024, 2, 1), []),
    ],
)
def test_contribution_dates(start, end, expected):
    assert valuation.pf_contribution_dates(start, end) == expected


@pytest.mark.parametrize("kind", ["epf", "vpf"])
@pytest.mark.parametrize("contributed", [None, D("90000")])
def test_recurring_within_fy_and_at_anchor(kind, contributed):
    pf = make_pf(kind=kind, balance_date=date(2026, 1, 15), interest_rate=D("10"),
                 monthly_contribution=D("2000"), contributed=contributed)
    for day in (date(2026, 1, 1), pf.balance_date):
        assert valuation.pf_accrual(pf.balance, pf.interest_rate, pf.balance_date, day,
                                    pf.monthly_contribution) == (D("0.00"), D("0.00"), 0)
        result = valuation.value_pf(pf, day)
        assert (result["current_value"], result["added_contributions"], result["added_months"]) == (
            D("100000.00"), D("0.00"), 0)

    # February's deposit earns nothing on the day it lands; the balance earned 17 days.
    result = valuation.value_pf(pf, date(2026, 2, 1))
    assert result["accrued_interest"] == D("465.75")
    assert result["current_value"] == D("102465.75")
    assert (result["added_contributions"], result["added_months"]) == (D("2000.00"), 1)
    assert result["invested"] == (D("92000.00") if contributed else result["current_value"])
    assert result["gain"] == (D("10465.75") if contributed else D("0.00"))


def test_march_credit_and_april_deposit_boundary():
    pf = make_pf(balance_date=date(2026, 1, 15), interest_rate=D("10"),
                 monthly_contribution=D("2000"), contributed=D("90000"))
    # Jan 15 to Mar 31: 75 days on the balance, 58 on Feb 1's deposit,
    # 30 on Mar 1's deposit. Apr 1 earns one day on the credited principal only.
    expected = [
        (date(2026, 3, 30), "2074.52", "106074.52", "4000.00", 2),
        (date(2026, 3, 31), "2103.01", "106103.01", "4000.00", 2),
        (date(2026, 4, 1), "2132.08", "108132.08", "6000.00", 3),
    ]
    for day, interest, current, added, months in expected:
        result = valuation.value_pf(pf, day)
        assert (result["accrued_interest"], result["current_value"],
                result["added_contributions"], result["added_months"]) == (
            D(interest), D(current), D(added), months)

    # A snapshot already on 31 March must start a new FY without another credit.
    pf.balance_date = date(2026, 3, 31)
    pf.balance = D("106103.01")
    result = valuation.value_pf(pf, date(2026, 4, 1))
    assert result["accrued_interest"] == D("29.07")
    assert result["current_value"] == D("108132.08")


@pytest.mark.parametrize("kind", ["epf", "vpf", "ppf"])
def test_full_leap_fy_and_three_year_annual_compounding(kind):
    pf = make_pf(kind=kind, balance_date=date(2023, 3, 31), interest_rate=D("10"),
                 monthly_contribution=D("1000") if kind == "ppf" else None,
                 opened_on=date(2011, 4, 1) if kind == "ppf" else None)
    # 366/366 on the first full FY, then 365/365 on each subsequent FY.
    for year, current in [(2024, "110000.00"), (2025, "121000.00"), (2026, "133100.00")]:
        result = valuation.value_pf(pf, date(year, 3, 31))
        assert result["current_value"] == D(current)
        assert result["accrued_interest"] == D(current) - pf.balance
        assert result["added_contributions"] == D("0.00")
        assert result["added_months"] == 0


def test_three_year_recurring_accrual_and_fy_interest_agreement():
    pf = make_pf(balance_date=date(2023, 3, 31), interest_rate=D("10"),
                 monthly_contribution=D("1000"), contributed=D("90000"))
    # Twelve deposits in each FY. Their days to 31 March sum to 2,366 (leap FY)
    # and 2,355 in each normal FY. Interest uses the opening balance every year.
    principal = pf.balance
    prior_interest = D(0)
    for months, year, fy_days, deposit_days in [(12, 2024, 366, 2366),
                                                (24, 2025, 365, 2355),
                                                (36, 2026, 365, 2355)]:
        a, b = date(year - 1, 3, 31), date(year, 3, 31)
        credit = cents((principal * fy_days + D(1000) * deposit_days) * D("0.10") / fy_days)
        assert valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                        pf.monthly_contribution, a, b) == credit
        assert valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                        pf.monthly_contribution, a, b + timedelta(days=200)) == credit
        prior_interest += credit
        principal += D(12000) + credit
        result = valuation.value_pf(pf, b)
        assert result["current_value"] == principal
        assert result["accrued_interest"] == prior_interest
        assert result["added_contributions"] == D(1000 * months)
        assert result["added_months"] == months
        assert result["invested"] == pf.contributed + D(1000 * months)


@pytest.mark.parametrize("kind", ["epf", "vpf", "ppf"])
def test_fy_to_date_and_projected_tax_agree_with_valuation(kind):
    pf = make_pf(kind=kind, balance_date=date(2023, 1, 1), interest_rate=D("10"),
                 monthly_contribution=D("1000"),
                 opened_on=date(2020, 4, 1) if kind == "ppf" else None)
    a, b, today = date(2023, 3, 31), date(2024, 3, 31), date(2023, 7, 1)
    monthly = pf.monthly_contribution if kind in ("epf", "vpf") else None
    prior = valuation.value_pf(pf, a)["accrued_interest"]
    for day in (today, b):
        expected = valuation.value_pf(pf, day)["accrued_interest"] - prior
        assert valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                        monthly, a, day) == expected
    assert valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                    monthly, a, a) == D("0.00")
    groups = portfolio.build_groups({"pf": [pf]}, today)
    free = analytics_tax.tax_overview(groups, {}, today)["tax_free"]
    assert free["interest_to_date"] == valuation.value_pf(pf, today)["accrued_interest"] - prior
    assert free["interest_projected"] == valuation.value_pf(pf, b)["accrued_interest"] - prior


def test_fy_window_starting_before_the_snapshot():
    a, b = date(2023, 3, 31), date(2024, 3, 31)
    pf = make_pf(balance_date=date(2024, 2, 1), interest_rate=D("10"), monthly_contribution=D("1000"))
    interest = valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                        pf.monthly_contribution, a, b)
    assert interest == cents((D(100000) * 59 + D(1000) * 30) * D("0.10") / 366)
    assert interest == valuation.value_pf(pf, b)["accrued_interest"]
    assert valuation.pf_fy_interest(pf.balance, pf.interest_rate, pf.balance_date,
                                    pf.monthly_contribution, a, pf.balance_date) == D("0.00")


BODY = {"name": "Recurring PF", "kind": "epf", "balance": 100000, "balance_date": "2025-10-15",
        "interest_rate": 8.25, "contributed": 90000, "monthly_contribution": 4321.25}


def update(client, headers, holding_id, balance, day):
    return client.post(f"/api/assets/pf/{holding_id}/update-value", headers=headers,
                       json={"balance": balance, "balance_date": day})


def stored(engine, holding_id):
    with Session(engine) as db:
        row = db.get(Pf, holding_id)
        return row.balance, row.balance_date, row.contributed, row.monthly_contribution


def assert_numeric_fields(row):
    for key in ("monthly_contribution", "added_contributions", "added_months"):
        assert isinstance(row[key], (int, float)) and not isinstance(row[key], (str, bool))


def test_api_reconcile_to_current_value_and_json_numbers(client, users, auth_engine, monkeypatch):
    today = date(2026, 2, 15)

    class FixedDate(date):
        @classmethod
        def today(cls):
            return today

    monkeypatch.setattr(portfolio, "date", FixedDate)
    headers = users[0]
    holding_id = add(client, headers, "pf", BODY)
    before = item(client, headers, "pf", holding_id)
    assert before["added_months"] == 4 and before["added_contributions"] == 17285
    assert_numeric_fields(before)
    assert_numeric_fields(group(client, headers, "pf")["items"][0])
    assert_numeric_fields(client.get("/api/holdings/pf", headers=headers).json()["items"][0])

    for _ in range(2):
        response = update(client, headers, holding_id, before["current_value"], today.isoformat())
        assert response.status_code == 200, response.json()
        assert response.json()["contributed"] == 107285
        after = item(client, headers, "pf", holding_id)
        assert after["gain"] == before["gain"]
        assert after["invested"] == before["invested"]
        assert after["added_months"] == 0 and after["added_contributions"] == 0
        assert after["monthly_contribution"] == BODY["monthly_contribution"]
    assert stored(auth_engine, holding_id) == (
        D(str(before["current_value"])), today, D("107285"), D("4321.25"))


def test_api_backdate_guards_forward_regression_and_full_put(client, users, auth_engine):
    headers = users[0]
    holding_id = add(client, headers, "pf", BODY)
    response = update(client, headers, holding_id, 110000, "2025-11-15")
    assert response.status_code == 200, response.json()
    assert response.json()["contributed"] == 94321.25
    before = stored(auth_engine, holding_id)
    rejected = update(client, headers, holding_id, 1, "2025-10-31")
    assert rejected.status_code == 422
    assert errors(rejected) == (["balance_date"], PF_BACKDATE_RECURRING_ERROR)
    assert stored(auth_engine, holding_id) == before

    allowed = update(client, headers, holding_id, 109500, "2025-11-01")
    assert allowed.status_code == 200, allowed.json()
    assert allowed.json()["contributed"] == 94321.25
    response = update(client, headers, holding_id, 115000, "2025-12-01")
    assert response.status_code == 200, response.json()
    assert response.json()["contributed"] == 98642.50
    assert response.json()["monthly_contribution"] == BODY["monthly_contribution"]

    edited = {**BODY, "balance_date": "2025-10-01", "contributed": 12345, "monthly_contribution": 555.55}
    response = client.put(f"/api/assets/pf/{holding_id}", headers=headers, json=edited)
    assert response.status_code == 200, response.json()
    assert stored(auth_engine, holding_id) == (D(100000), date(2025, 10, 1), D(12345), D("555.55"))
    assert asset(client, headers, "pf", holding_id)["monthly_contribution"] == 555.55

    ppf = {**edited, "kind": "ppf", "opened_on": "2020-01-01"}
    response = client.put(f"/api/assets/pf/{holding_id}", headers=headers, json=ppf)
    assert response.status_code == 200, response.json()
    assert response.json()["monthly_contribution"] is None
    assert client.delete(f"/api/assets/pf/{holding_id}", headers=headers).status_code == 200


def test_api_contributed_cap_and_rejected_update_leave_snapshot_unchanged(client, users, auth_engine):
    headers = users[0]
    holding_id = add(client, headers, "pf", {**BODY, "contributed": str(MAX_MONEY - D("0.01")),
                                             "monthly_contribution": "0.01"})
    response = update(client, headers, holding_id, 110000, "2025-11-01")
    assert response.status_code == 200, response.json()
    assert D(str(response.json()["contributed"])) == MAX_MONEY
    before = stored(auth_engine, holding_id)
    response = update(client, headers, holding_id, 123456, "2025-12-01")
    assert response.status_code == 422
    assert errors(response) == (["balance_date"], PF_CONTRIBUTED_MAX_ERROR)
    assert stored(auth_engine, holding_id) == before


def test_api_contributed_unknown_remains_unknown_on_forward_and_backdate(client, users, auth_engine):
    headers = users[0]
    holding_id = add(client, headers, "pf", {**BODY, "contributed": None})
    assert update(client, headers, holding_id, 110000, "2025-12-15").status_code == 200
    assert update(client, headers, holding_id, 100000, "2025-10-01").status_code == 200
    assert stored(auth_engine, holding_id) == (D(100000), date(2025, 10, 1), None, D("4321.25"))


def test_networth_interior_day_agrees_with_dashboard_for_recurring_pf():
    today = date(2026, 4, 1)
    records = {"pf": [make_pf(balance_date=date(2024, 11, 15), monthly_contribution=D("1234.56"),
                              contributed=D("90000")),
                      make_pf(balance_date=date(2025, 3, 31), monthly_contribution=D("4321.25"))]}
    dash = portfolio.build_dashboard(portfolio.build_groups(records, today))
    # The final history point is overwritten with supplied totals. Compare an interior one.
    history = networth.build_history("1m", today + timedelta(days=1), records, {}, {}, {}, (D(0), D(0)))
    point = next(p for p in history["points"] if p["date"] == today.isoformat())
    assert (point["invested"], point["current"]) == (dash["total_invested"], dash["total_current"])
