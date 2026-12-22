from typing import Annotated

from fastapi import Query
from sqlalchemy import select

from ..budget import month_bounds
from ..models import Expense
from ..schemas import MONTH_PATTERN, ExpenseIn, ExpenseOut
from .common import DB, crud_router

router = crud_router(
    prefix="/api/expenses", tag="expenses", model=Expense,
    schema_in=ExpenseIn, schema_out=ExpenseOut, with_list=False,
)


@router.get("", response_model=list[ExpenseOut])
def list_expenses(db: DB, month: Annotated[str | None, Query(pattern=MONTH_PATTERN)] = None):
    stmt = select(Expense).order_by(Expense.spent_on.desc(), Expense.id.desc())
    if month:
        start, end = month_bounds(month)
        stmt = stmt.where(Expense.spent_on >= start, Expense.spent_on <= end)
    return db.scalars(stmt).all()
