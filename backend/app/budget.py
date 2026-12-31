"""The money rules: savings target, spending budget, daily limit, dues and alerts.

Everything here is plain Python over plain objects, so it can be tested
without a database.
"""

from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from math import floor

DUE_SOON_DAYS = 3
DOCUMENT_WARNING_DAYS = 30
LOOKAHEAD_DAYS = 14  # warn about next month's auto-debits this far ahead
# Auto savings never takes more than this share of what is left after fixed payments,
# so there is always money left to live on.
MAX_SAVINGS_SHARE_OF_FREE_MONEY = 0.5
HEALTHY_FIXED_SHARE = 0.5
EMERGENCY_FUND_MONTHS = 3

DEFAULT_BUDGET_SHARES = [
    ("Food", 25),
    ("Groceries", 20),
    ("Fuel", 15),
    ("Shopping", 10),
    ("Travel", 5),
    ("Bills", 5),
    ("Health", 5),
    ("Fun", 5),
    ("Family", 5),
    ("Other", 5),
]


def month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def month_bounds(month: str) -> tuple[date, date]:
    year, mon = (int(part) for part in month.split("-"))
    return date(year, mon, 1), date(year, mon, monthrange(year, mon)[1])


def due_date_in_month(due_day: int, month: str) -> date:
    """Due day 31 falls on the last day in shorter months."""
    start, end = month_bounds(month)
    return start.replace(day=min(due_day, end.day))


def applies_in_month(rec, month: str) -> bool:
    if not rec.active:
        return False
    if rec.start_month and month < rec.start_month:
        return False
    if rec.end_month and month > rec.end_month:
        return False
    return True


DEBT_CATEGORIES = ("emi", "loan")


def _months_between(first: str, last: str) -> int:
    """Months from `first` to `last`, both counted ("2027-01" to "2027-01" is 1)."""
    y1, m1 = (int(x) for x in first.split("-"))
    y2, m2 = (int(x) for x in last.split("-"))
    return (y2 - y1) * 12 + (m2 - m1) + 1


def debt_overview(month: str, recurring, payments) -> dict:
    """Total still owed ("kadam") on EMIs and loans.

    Known only for payments with a last month: amount x payments left, where
    this month's payment no longer counts once it is marked paid. Payments
    without a last month are listed so the user can add one.
    """
    items, open_ended = [], []
    for rec in recurring:
        if not rec.active or rec.category not in DEBT_CATEGORIES:
            continue
        if not rec.end_month:
            open_ended.append({"id": rec.id, "name": rec.name, "amount": _money(rec.amount)})
            continue
        first = max(month, rec.start_month or month)
        left = _months_between(first, rec.end_month)
        if first == month and rec.id in payments:
            left -= 1
        if left <= 0:
            continue
        items.append({
            "id": rec.id, "name": rec.name, "amount": _money(rec.amount), "payments_left": left,
            "left": _money(rec.amount * left), "last_month": rec.end_month,
        })
    items.sort(key=lambda d: (d["last_month"], -d["left"]))
    return {
        "total": _money(sum(d["left"] for d in items)),
        "items": items,
        "open_ended": sorted(open_ended, key=lambda d: -d["amount"]),
        "open_ended_monthly": _money(sum(d["amount"] for d in open_ended)),
    }


def suggest_savings(income: float, fixed: float, percent: float) -> float:
    """Save `percent` of income, but never more than half of the money left after
    fixed payments. Rounded down to the nearest 100."""
    free = income - fixed
    if free <= 0 or percent <= 0:
        return 0.0
    target = min(income * percent / 100, free * MAX_SAVINGS_SHARE_OF_FREE_MONEY)
    return float(floor(target / 100) * 100)


def inr(amount: float) -> str:
    """Format with Indian digit grouping: 1234567 -> ₹12,34,567."""
    digits = str(int(round(abs(amount))))
    if len(digits) > 3:
        head, tail = digits[:-3], digits[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        digits = ",".join(groups) + "," + tail
    return ("-" if amount < 0 else "") + "₹" + digits


def _money(value: float) -> float:
    return round(value, 2)


def _short(d: date) -> str:
    return f"{d.day} {d.strftime('%b')}"


def _due_status(rec, due: date, today: date, paid: bool) -> str:
    if paid:
        return "paid"
    if due < today:
        # The bank takes auto-debits by itself: ask to confirm rather than call it overdue.
        return "confirm" if rec.method == "auto_debit" else "overdue"
    if due == today:
        return "due_today"
    if (due - today).days <= DUE_SOON_DAYS:
        return "due_soon"
    return "upcoming"


def _names(items) -> str:
    return ", ".join(item["name"] for item in items)


def build_summary(
    today,
    incomes,
    recurring,
    payments,
    expenses,
    settings,
    accounts,
    budget_shares=DEFAULT_BUDGET_SHARES,
    documents=(),
    next_payments=None,
):
    """
    today          -- the date to plan for
    incomes        -- Income rows
    recurring      -- Recurring rows
    payments       -- {recurring_id: PaymentRecord} for today's month
    expenses       -- Expense rows within today's month
    settings       -- SettingsModel
    accounts       -- {account_id: Account}
    budget_shares  -- [(category, percent)] splitting the spending money
    documents      -- Document rows (for expiry reminders)
    next_payments  -- {recurring_id: PaymentRecord} for next month (paid early)
    """
    next_payments = next_payments or {}
    month = month_key(today)
    month_start, month_end = month_bounds(month)
    days_in_month = month_end.day
    days_left = days_in_month - today.day + 1  # today included

    # In the month tracking began, the budget only covers the days from then on.
    budget_start = month_start
    if settings.plan_start and month_start < settings.plan_start <= month_end:
        budget_start = min(settings.plan_start, today)
    budget_days = (month_end - budget_start).days + 1

    # --- The monthly plan -------------------------------------------------
    income_total = sum(i.amount for i in incomes if i.active)
    bills = [r for r in recurring if applies_in_month(r, month)]
    fixed_total = sum(r.amount for r in bills)
    free_money = income_total - fixed_total

    suggested = suggest_savings(income_total, fixed_total, settings.auto_savings_percent)
    savings_target = suggested if settings.savings_mode == "auto" else settings.savings_amount
    spendable = free_money - savings_target  # a full month's spending money

    daily_base = max(0.0, spendable) / days_in_month
    spend_budget = daily_base * budget_days if spendable > 0 else spendable

    # --- Spending so far --------------------------------------------------
    counted = [e for e in expenses if budget_start <= e.spent_on <= today]
    spent_month = sum(e.amount for e in counted)
    spent_before_today = sum(e.amount for e in counted if e.spent_on < today)
    spent_today = sum(e.amount for e in counted if e.spent_on == today)

    # The daily limit re-balances every day: whatever is left for the month is
    # spread over the days that remain. Spend less today, tomorrow gets more.
    daily_limit = max(0.0, spend_budget - spent_before_today) / days_left
    remaining_today = daily_limit - spent_today
    planned_by_today = daily_base * ((today - budget_start).days + 1)

    # --- Category budgets -------------------------------------------------
    spent_by_category: dict[str, float] = defaultdict(float)
    for e in counted:
        spent_by_category[e.category] += e.amount
    categories = []
    for name, percent in budget_shares:
        budget = max(0.0, spend_budget) * percent / 100
        spent = spent_by_category.pop(name, 0.0)
        categories.append({
            "category": name, "percent": percent,
            "plan": _money(max(0.0, spendable) * percent / 100),
            "budget": _money(budget), "spent": _money(spent), "left": _money(budget - spent),
        })
    for name, spent in spent_by_category.items():  # categories without a budget
        categories.append({"category": name, "percent": 0, "plan": 0, "budget": 0,
                           "spent": _money(spent), "left": _money(-spent)})

    # --- Fixed payments this month ----------------------------------------
    dues = []
    for r in bills:
        due = due_date_in_month(r.due_day, month)
        record = payments.get(r.id)
        account = accounts.get(r.account_id)
        dues.append({
            "id": r.id,
            "name": r.name,
            "amount": _money(r.amount),
            "due_date": due.isoformat(),
            "days_until": (due - today).days,
            "status": _due_status(r, due, today, record is not None),
            "category": r.category,
            "method": r.method,
            "payee": r.payee,
            "account_id": r.account_id,
            "account_name": account.name if account else None,
            "paid_on": record.paid_on.isoformat() if record else None,
            "paid_amount": _money(record.amount) if record else None,
        })
    dues.sort(key=lambda d: (d["status"] == "paid", d["due_date"], d["name"]))
    fixed_paid = sum(d["paid_amount"] for d in dues if d["status"] == "paid")
    fixed_pending = sum(d["amount"] for d in dues if d["status"] != "paid")

    # How much each account must still hold for payments that haven't left it yet:
    # the rest of this month, plus next month's that fall within the look-ahead window.
    pending = [(d["account_id"], d["name"], d["amount"], d["due_date"])
               for d in dues if d["account_id"] is not None and d["status"] not in ("paid", "confirm")]
    next_month = month_key(month_end + timedelta(days=1))
    for r in recurring:
        if r.account_id is None or r.id in next_payments or not applies_in_month(r, next_month):
            continue
        due = due_date_in_month(r.due_day, next_month)
        if (due - today).days <= LOOKAHEAD_DAYS:
            pending.append((r.account_id, r.name, _money(r.amount), due.isoformat()))
    needs: dict[int, dict] = {}
    for account_id, name, amount, due_iso in pending:
        account = accounts[account_id]
        entry = needs.setdefault(account_id, {
            "account_id": account.id, "account_name": account.name,
            "balance": account.balance, "balance_updated_on":
                account.balance_updated_on.isoformat() if account.balance_updated_on else None,
            "amount": 0.0, "next_due": due_iso, "items": [],
        })
        entry["amount"] = _money(entry["amount"] + amount)
        entry["next_due"] = min(entry["next_due"], due_iso)
        entry["items"].append(name)
    for entry in needs.values():
        known = entry["balance"] is not None
        entry["shortfall"] = _money(max(0.0, entry["amount"] - entry["balance"])) if known else None
    account_needs = sorted(needs.values(), key=lambda n: n["next_due"])

    # --- Documents that expire soon ---------------------------------------
    expiring = []
    for doc in documents:
        if doc.expires_on and doc.expires_on <= today + timedelta(days=DOCUMENT_WARNING_DAYS):
            expiring.append({"id": doc.id, "title": doc.title, "expires_on": doc.expires_on.isoformat(),
                             "days_left": (doc.expires_on - today).days})
    expiring.sort(key=lambda d: d["expires_on"])

    # --- Alerts -----------------------------------------------------------
    alerts = []
    overdue = [d for d in dues if d["status"] == "overdue"]
    if overdue:
        alerts.append({"level": "danger", "target": "bills", "text": f"Overdue: {_names(overdue)}. Pay now, then mark as sent."})
    due_now = [d for d in dues if d["status"] == "due_today"]
    if due_now:
        alerts.append({"level": "warn", "target": "bills", "text": f"Due today: {_names(due_now)}."})
    for n in account_needs:
        if n["shortfall"]:
            alerts.append({"level": "danger", "target": "accounts",
                           "text": f"{n['account_name']} is {inr(n['shortfall'])} short for "
                                   f"{', '.join(n['items'])} ({_short(date.fromisoformat(n['next_due']))}). "
                                   "Add money before then."})
    for doc in expiring:
        if doc["days_left"] < 0:
            alerts.append({"level": "danger", "target": "documents", "text": f"{doc['title']} expired on "
                                                      f"{_short(date.fromisoformat(doc['expires_on']))}. Renew it."})
        else:
            alerts.append({"level": "warn", "target": "documents", "text": f"{doc['title']} expires in {doc['days_left']} "
                                                    f"day{'s' if doc['days_left'] != 1 else ''}. Renew it soon."})
    to_confirm = [d for d in dues if d["status"] == "confirm"]
    if to_confirm:
        alerts.append({"level": "info", "target": "bills",
                       "text": f"Check your bank and confirm these auto-debits: {_names(to_confirm)}."})
    if income_total <= 0:
        alerts.append({"level": "info", "target": "plan",
                       "text": "Add your monthly income in Plan so the app can work out your budget."})
    elif spendable < 0:
        alerts.append({"level": "danger", "target": "plan",
                       "text": "Fixed payments and savings are more than your income. "
                               "Lower the savings target or review your bills."})
    elif fixed_total / income_total > HEALTHY_FIXED_SHARE:
        alerts.append({"level": "warn", "target": "bills",
                       "text": f"EMIs and fixed payments take {fixed_total / income_total:.0%} of your income. "
                               "Keep it under 50%: avoid new loans until one closes."})
    if remaining_today < 0:
        alerts.append({"level": "warn", "target": "spend",
                       "text": f"You are {inr(-remaining_today)} over today's limit. "
                               "The rest of the month's daily limit will be a little lower."})
    elif spent_month > planned_by_today and today > budget_start:
        alerts.append({"level": "info", "target": "spend",
                       "text": f"You have spent {inr(spent_month - planned_by_today)} more than planned "
                               "so far this month."})

    def share(part: float) -> float:
        return round(part / income_total, 4) if income_total > 0 else 0

    return {
        "date": today.isoformat(),
        "month": month,
        "days_in_month": days_in_month,
        "days_left": days_left,
        "budget_start": budget_start.isoformat(),
        "prorated": budget_start > month_start,
        "income": _money(income_total),
        "fixed": _money(fixed_total),
        "fixed_paid": _money(fixed_paid),
        "fixed_pending": _money(fixed_pending),
        "free_money": _money(free_money),
        "savings": {
            "mode": settings.savings_mode,
            "target": _money(savings_target),
            "suggested": _money(suggested),
            "percent": settings.auto_savings_percent,
        },
        "spendable": _money(spendable),
        "spend_budget": _money(spend_budget),
        "shares": {"fixed": share(fixed_total), "savings": share(savings_target),
                   "spending": share(max(0.0, spendable))},
        "spent_month": _money(spent_month),
        "spent_today": _money(spent_today),
        "remaining_month": _money(spend_budget - spent_month),
        "daily": {
            "base": _money(daily_base),
            "weekly": _money(daily_base * 7),
            "limit_today": _money(daily_limit),
            "remaining_today": _money(remaining_today),
        },
        "pace": {"planned_by_today": _money(planned_by_today), "spent": _money(spent_month)},
        "emergency_fund_target": _money(EMERGENCY_FUND_MONTHS * (fixed_total + max(0.0, spendable))),
        "dues": dues,
        "account_needs": account_needs,
        "categories": categories,
        "documents_expiring": expiring,
        "alerts": alerts,
        "debts": debt_overview(month, recurring, payments),
    }
