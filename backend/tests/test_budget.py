from datetime import date
from types import SimpleNamespace as NS

from app.budget import build_summary, due_date_in_month, inr, suggest_savings
from app.schemas import SettingsModel

SALARY = [NS(amount=40000, active=True)]


def rec(id, amount, due_day, **kw):
    base = dict(id=id, name=f"r{id}", amount=amount, due_day=due_day, category="emi",
                method="auto_debit", account_id=None, payee=None, start_month=None,
                end_month=None, active=True)
    base.update(kw)
    return NS(**base)


def spend(amount, day, category="Food", month=(2027, 6)):
    return NS(amount=amount, category=category, spent_on=date(*month, day))


def manual(amount, **kw):
    return SettingsModel(savings_mode="manual", savings_amount=amount, **kw)


def test_suggest_savings_caps_at_half_of_free_money():
    assert suggest_savings(40000, 18900, 20) == 8000  # 20% of income fits
    assert suggest_savings(40000, 35000, 20) == 2500  # capped at half of 5000
    assert suggest_savings(40000, 45000, 20) == 0


def test_due_day_31_falls_on_last_day_of_short_month():
    assert due_date_in_month(31, "2027-02") == date(2027, 2, 28)


def test_indian_grouping():
    assert inr(1234567) == "₹12,34,567"
    assert inr(-500) == "-₹500"


def test_daily_limit_rebalances_after_overspending():
    # 30-day month: 40000 - 20000 - 10000 = 10000 to spend = 333.33/day
    s = build_summary(date(2027, 6, 2), SALARY, [rec(1, 20000, 5)], {}, [spend(1000, 1)],
                      manual(10000), {})
    assert s["spendable"] == 10000
    assert s["daily"]["base"] == 333.33
    assert s["daily"]["weekly"] == round(10000 / 30 * 7, 2)
    assert s["daily"]["limit_today"] == round(9000 / 29, 2)  # 9000 left over 29 days


def test_first_month_counts_from_the_day_tracking_began():
    # Started on the 21st of a 30-day month: 10 days of budget, not 30.
    settings = manual(10000, plan_start=date(2027, 6, 21))
    s = build_summary(date(2027, 6, 21), SALARY, [rec(1, 20000, 5)], {}, [], settings, {})
    assert s["prorated"] is True
    assert s["spend_budget"] == round(10000 / 30 * 10, 2)
    assert s["daily"]["limit_today"] == s["daily"]["base"]
    # The next month is a full month again.
    s = build_summary(date(2027, 7, 1), SALARY, [rec(1, 20000, 5)], {}, [], settings, {})
    assert s["prorated"] is False
    assert s["spend_budget"] == 10000


def test_past_auto_debit_asks_for_confirmation_but_transfer_is_overdue():
    bills = [rec(1, 5000, 3), rec(2, 2000, 3, method="send_to_person", payee="Nidhin")]
    s = build_summary(date(2027, 6, 10), SALARY, bills, {}, [], manual(0), {})
    status = {d["id"]: d["status"] for d in s["dues"]}
    assert status == {1: "confirm", 2: "overdue"}


def test_shortfall_when_bank_balance_is_too_low():
    hdfc = NS(id=7, name="HDFC Bank", balance=3000.0, balance_updated_on=date(2027, 6, 1))
    s = build_summary(date(2027, 6, 1), SALARY, [rec(1, 5375, 5, account_id=7)], {}, [],
                      manual(0), {7: hdfc})
    need = s["account_needs"][0]
    assert need["amount"] == 5375 and need["shortfall"] == 2375
    assert any("short" in a["text"] for a in s["alerts"])


def test_balance_check_looks_into_next_month():
    kotak = NS(id=2, name="Kotak", balance=1000.0, balance_updated_on=date(2027, 6, 25))
    bills = [rec(1, 8025, 3, account_id=2)]
    # 25 June: June's debit is done (confirm), July 3rd is 8 days away.
    s = build_summary(date(2027, 6, 25), SALARY, bills, {}, [], manual(0), {2: kotak})
    assert s["account_needs"][0]["next_due"] == "2027-07-03"
    assert s["account_needs"][0]["shortfall"] == 7025
    # 10 June: July is too far away to warn about yet.
    s = build_summary(date(2027, 6, 10), SALARY, bills, {}, [], manual(0), {2: kotak})
    assert s["account_needs"] == []


def test_category_budgets_split_spending_money():
    s = build_summary(date(2027, 6, 2), SALARY, [rec(1, 20000, 5)], {},
                      [spend(600, 1, "Food"), spend(50, 2, "Pets")], manual(10000), {},
                      budget_shares=[("Food", 60), ("Fuel", 40)])
    by_name = {c["category"]: c for c in s["categories"]}
    assert by_name["Food"]["budget"] == 6000 and by_name["Food"]["left"] == 5400
    assert by_name["Fuel"]["budget"] == 4000
    assert by_name["Pets"]["budget"] == 0 and by_name["Pets"]["spent"] == 50


def test_document_expiry_alert():
    doc = NS(id=1, title="Bike insurance", expires_on=date(2027, 6, 20))
    s = build_summary(date(2027, 6, 10), SALARY, [], {}, [], manual(0), {}, documents=[doc])
    assert s["documents_expiring"][0]["days_left"] == 10
    assert any("Bike insurance expires in 10 days" in a["text"] for a in s["alerts"])


def test_ended_emi_is_not_counted():
    bills = [rec(1, 5000, 5, end_month="2027-03"), rec(2, 1000, 5, active=False)]
    s = build_summary(date(2027, 4, 10), [NS(amount=10000, active=True)], bills, {}, [], manual(0), {})
    assert s["fixed"] == 0
    assert s["dues"] == []


def test_total_debt_counts_payments_left():
    from app.budget import debt_overview

    bike = rec(1, 5375, 5, end_month="2027-01")
    friend = rec(2, 3000, 31, category="loan", start_month="2027-01", end_month="2027-01")
    scooter = rec(3, 8025, 3)  # no last month: listed, not totalled
    rent = rec(4, 7000, 2, category="rent")  # not a debt
    d = debt_overview("2026-12", [bike, friend, scooter, rent], payments={1: object()})
    # Bike: December is paid, so only January is left. Friend: January only.
    assert [(i["id"], i["payments_left"]) for i in d["items"]] == [(1, 1), (2, 1)]
    assert d["total"] == 5375 + 3000
    assert [o["id"] for o in d["open_ended"]] == [3]
    assert debt_overview("2027-02", [bike, friend], payments={})["total"] == 0
