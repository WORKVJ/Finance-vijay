from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Account

DB = Annotated[Session, Depends(get_db)]


def get_or_404(db: Session, model, item_id: int):
    item = db.get(model, item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="Not found.")
    return item


def ensure_account(db: Session, account_id: int | None) -> None:
    if account_id is not None and db.get(Account, account_id) is None:
        raise HTTPException(status_code=400, detail="That account does not exist.")


def crud_router(*, prefix, tag, model, schema_in, schema_out, order_by=(), with_list=True):
    """List / create / update / delete routes for one table."""
    router = APIRouter(prefix=prefix, tags=[tag])

    if with_list:

        @router.get("", response_model=list[schema_out])
        def list_items(db: DB):
            return db.scalars(select(model).order_by(*order_by)).all()

    @router.post("", response_model=schema_out, status_code=201)
    def create_item(data: schema_in, db: DB):
        ensure_account(db, getattr(data, "account_id", None))
        item = model(**data.model_dump())
        db.add(item)
        db.commit()
        db.refresh(item)
        return item

    @router.put("/{item_id}", response_model=schema_out)
    def update_item(item_id: int, data: schema_in, db: DB):
        item = get_or_404(db, model, item_id)
        ensure_account(db, getattr(data, "account_id", None))
        for key, value in data.model_dump().items():
            setattr(item, key, value)
        db.commit()
        db.refresh(item)
        return item

    @router.delete("/{item_id}", status_code=204)
    def delete_item(item_id: int, db: DB):
        db.delete(get_or_404(db, model, item_id))
        db.commit()
        return Response(status_code=204)

    return router
