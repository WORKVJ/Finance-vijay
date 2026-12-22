from datetime import date
from typing import Annotated

from fastapi import Path, Response
from sqlalchemy import select

from ..models import PaymentRecord, Recurring
from ..schemas import MONTH_PATTERN, PaymentIn, PaymentOut, RecurringIn, RecurringOut
from .common import DB, crud_router, get_or_404

router = crud_router(
    prefix="/api/recurring", tag="bills", model=Recurring,
    schema_in=RecurringIn, schema_out=RecurringOut,
    order_by=(Recurring.due_day, Recurring.name),
)


def _record(db, recurring_id: int, month: str):
    return db.scalar(
        select(PaymentRecord).where(
            PaymentRecord.recurring_id == recurring_id, PaymentRecord.month == month
        )
    )


@router.get("/{item_id}/payments", response_model=list[PaymentOut])
def payment_history(item_id: int, db: DB):
    get_or_404(db, Recurring, item_id)
    return db.scalars(
        select(PaymentRecord)
        .where(PaymentRecord.recurring_id == item_id)
        .order_by(PaymentRecord.month.desc())
    ).all()


@router.post("/{item_id}/payments", response_model=PaymentOut, status_code=201)
def mark_paid(item_id: int, data: PaymentIn, db: DB):
    rec = get_or_404(db, Recurring, item_id)
    record = _record(db, item_id, data.month)
    if record is None:
        record = PaymentRecord(recurring_id=item_id, month=data.month)
        db.add(record)
    record.paid_on = data.paid_on or date.today()
    record.amount = data.amount if data.amount is not None else rec.amount
    db.commit()
    db.refresh(record)
    return record


@router.delete("/{item_id}/payments/{month}", status_code=204)
def unmark_paid(item_id: int, month: Annotated[str, Path(pattern=MONTH_PATTERN)], db: DB):
    record = _record(db, item_id, month)
    if record is not None:
        db.delete(record)
        db.commit()
    return Response(status_code=204)
