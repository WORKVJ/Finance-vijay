from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import select

from ..budget import build_summary, month_bounds, month_key
from ..database import HOSTED, STORAGE
from ..models import Account, Document, Expense, Income, PaymentRecord, Recurring, Setting
from .common import DB
from .documents import MAX_UPLOAD_MB
from .savings import read_budget_shares, read_settings

router = APIRouter(prefix="/api", tags=["summary"])


@router.get("/summary")
def summary(db: DB, on: Annotated[date | None, Query(alias="date")] = None):
    """Today's spending limit, the month's plan, dues and alerts.

    Pass `date` (the phone's local date) so the plan matches the user's day.
    """
    today = on or date.today()
    month = month_key(today)
    start, end = month_bounds(month)
    next_month = month_key(end + timedelta(days=1))

    def paid_in(m: str):
        return {p.recurring_id: p for p in db.scalars(select(PaymentRecord).where(PaymentRecord.month == m))}

    payments = paid_in(month)
    expenses = db.scalars(
        select(Expense).where(Expense.spent_on >= start, Expense.spent_on <= end)
    ).all()
    result = build_summary(
        today=today,
        incomes=db.scalars(select(Income)).all(),
        recurring=db.scalars(select(Recurring)).all(),
        payments=payments,
        expenses=expenses,
        settings=read_settings(db),
        accounts={a.id: a for a in db.scalars(select(Account))},
        budget_shares=[(s.category, s.percent) for s in read_budget_shares(db)],
        documents=db.scalars(select(Document).where(Document.expires_on.is_not(None))).all(),
        next_payments=paid_in(next_month),
    )

    # About the server rather than the money.
    result["server"] = {"storage": STORAGE, "max_upload_mb": MAX_UPLOAD_MB}
    if STORAGE == "temporary":
        result["alerts"].insert(0, {
            "level": "danger", "target": "settings",
            "text": "This online copy has no database yet, so anything you enter will be lost. "
                    "Add DATABASE_URL on your host (see README).",
        })
    if HOSTED and db.get(Setting, "password_is_default") is not None:
        result["alerts"].insert(0, {
            "level": "danger", "target": "settings",
            "text": "You are still using the starting password on a public website. Change it in Settings now.",
        })
    return result
