from ..models import Account, Income
from ..schemas import AccountIn, AccountOut, IncomeIn, IncomeOut
from .common import crud_router

accounts_router = crud_router(
    prefix="/api/accounts", tag="setup", model=Account,
    schema_in=AccountIn, schema_out=AccountOut, order_by=(Account.name,),
)

incomes_router = crud_router(
    prefix="/api/incomes", tag="setup", model=Income,
    schema_in=IncomeIn, schema_out=IncomeOut, order_by=(Income.amount.desc(),),
)
