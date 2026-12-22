"""Starting data, added once on the very first run. Everything can be edited in the app."""

import os
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import hash_password
from .budget import DEFAULT_BUDGET_SHARES
from .models import Account, BudgetShare, Income, Recurring, Setting, User

# First login only. Change it in the app: Settings → Change password.
# Online, set APP_USERNAME and APP_PASSWORD on the host before the first start.
BUILT_IN_PASSWORD = "vijay123"
DEFAULT_USERNAME = (os.environ.get("APP_USERNAME") or "vijay").strip().lower()
DEFAULT_PASSWORD = os.environ.get("APP_PASSWORD") or BUILT_IN_PASSWORD


def ensure_user(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)) is None:
        db.add(User(username=DEFAULT_USERNAME, password_hash=hash_password(DEFAULT_PASSWORD)))
        if DEFAULT_PASSWORD == BUILT_IN_PASSWORD:
            # Cleared when the password is changed. Online, the app nags until then.
            db.merge(Setting(key="password_is_default", value="1"))
        db.commit()


def ensure_defaults(db: Session) -> None:
    """Settings added in later versions, filled in for databases that predate them."""
    if db.get(Setting, "plan_start") is None:
        # The first month's budget counts from the day tracking began.
        db.add(Setting(key="plan_start", value=date.today().isoformat()))
    if db.scalar(select(BudgetShare.category).limit(1)) is None:
        db.add_all(
            BudgetShare(category=name, percent=percent, position=i)
            for i, (name, percent) in enumerate(DEFAULT_BUDGET_SHARES)
        )
    db.commit()


def seed_if_empty(db: Session) -> None:
    if db.get(Setting, "seeded") is not None:
        return

    hdfc = Account(name="HDFC Bank", kind="bank")
    kotak = Account(name="Kotak Bank", kind="bank")
    db.add_all([hdfc, kotak])
    db.flush()

    db.add(Income(name="Salary", amount=40000, credit_day=1))

    db.add_all(
        [
            Recurring(name="Bike EMI", amount=5375, due_day=5, category="emi",
                      method="auto_debit", account_id=hdfc.id),
            Recurring(name="Scooter EMI", amount=8025, due_day=3, category="emi",
                      method="auto_debit", account_id=kotak.id),
            Recurring(name="Phone", amount=3500, due_day=1, category="emi",
                      method="send_to_person", payee="Nidhin"),
            Recurring(name="Slice", amount=2000, due_day=5, category="loan",
                      method="send_to_person", payee="Amaljith"),
        ]
    )

    db.add_all(
        [
            Setting(key="savings_mode", value="auto"),
            Setting(key="auto_savings_percent", value="20"),
            Setting(key="savings_amount", value="0"),
            Setting(key="seeded", value="1"),
        ]
    )
    db.commit()
