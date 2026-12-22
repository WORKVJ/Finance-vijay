from fastapi import APIRouter
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import BudgetShare, SavingsGoal, Setting
from ..schemas import BudgetShareIn, BudgetSharesIn, ContributionIn, GoalIn, GoalOut, SettingsModel
from .common import DB, crud_router, get_or_404

goals_router = crud_router(
    prefix="/api/goals", tag="savings", model=SavingsGoal,
    schema_in=GoalIn, schema_out=GoalOut, order_by=(SavingsGoal.id,),
)


@goals_router.post("/{item_id}/contribute", response_model=GoalOut)
def contribute(item_id: int, data: ContributionIn, db: DB):
    """Positive amount adds to the goal, negative takes money out."""
    goal = get_or_404(db, SavingsGoal, item_id)
    goal.saved_amount = max(0.0, goal.saved_amount + data.amount)
    db.commit()
    db.refresh(goal)
    return goal


# ---- Settings -------------------------------------------------------------

settings_router = APIRouter(prefix="/api/settings", tags=["savings"])


def read_settings(db: Session) -> SettingsModel:
    stored = {s.key: s.value for s in db.scalars(select(Setting))}
    values = {key: stored[key] for key in SettingsModel.model_fields if key in stored}
    return SettingsModel(**values)


@settings_router.get("", response_model=SettingsModel)
def get_settings(db: DB):
    return read_settings(db)


@settings_router.put("", response_model=SettingsModel)
def save_settings(data: SettingsModel, db: DB):
    """Saves only the fields sent, so one screen can't reset another's settings."""
    for key, value in data.model_dump(exclude_unset=True).items():
        if value is None:
            db.execute(delete(Setting).where(Setting.key == key))
        else:
            db.merge(Setting(key=key, value=str(value)))
    db.commit()
    return read_settings(db)


# ---- Category budgets -----------------------------------------------------

budgets_router = APIRouter(prefix="/api/budgets", tags=["savings"])


def read_budget_shares(db: Session) -> list[BudgetShare]:
    return db.scalars(select(BudgetShare).order_by(BudgetShare.position)).all()


@budgets_router.get("", response_model=list[BudgetShareIn])
def get_budget_shares(db: DB):
    return [BudgetShareIn(category=s.category, percent=s.percent) for s in read_budget_shares(db)]


@budgets_router.put("", response_model=list[BudgetShareIn])
def save_budget_shares(data: BudgetSharesIn, db: DB):
    db.execute(delete(BudgetShare))
    for position, share in enumerate(data.shares):
        db.add(BudgetShare(category=share.category.strip(), percent=share.percent, position=position))
    db.commit()
    return get_budget_shares(db)
