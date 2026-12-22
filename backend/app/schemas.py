from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

MONTH_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])$"
Month = Annotated[str, Field(pattern=MONTH_PATTERN, examples=["2026-12"])]

AccountKind = Literal["bank", "wallet", "card", "cash"]
AccountType = Literal["savings", "salary", "current", "nre", "nro", "other"]
BillCategory = Literal["emi", "loan", "bill", "rent", "insurance", "subscription", "other"]
PayMethod = Literal["auto_debit", "send_to_person", "pay_manually"]
SavingsMode = Literal["auto", "manual"]
DocCategory = Literal[
    "identity", "bank", "loan", "insurance", "tax", "salary", "property", "vehicle", "medical", "other"
]

Name = Annotated[str, Field(min_length=1, max_length=80)]
Note = Annotated[str | None, Field(default=None, max_length=200)]


class _Clean(BaseModel):
    @field_validator("*", mode="before")
    @classmethod
    def _strip_text(cls, value):
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


# ---- Accounts -------------------------------------------------------------


class AccountIn(_Clean):
    name: Name
    kind: AccountKind = "bank"
    bank_name: str | None = Field(default=None, max_length=80)
    holder_name: str | None = Field(default=None, max_length=80)
    account_number: str | None = Field(default=None, pattern=r"^[A-Za-z0-9]{4,34}$")
    ifsc: str | None = Field(default=None, pattern=r"^[A-Z]{4}0[A-Z0-9]{6}$")
    branch: str | None = Field(default=None, max_length=120)
    account_type: AccountType | None = None
    upi_id: str | None = Field(default=None, max_length=80, pattern=r"^[\w.\-]+@[\w.\-]+$")
    balance: float | None = None
    balance_updated_on: date | None = None
    note: Note = None

    @field_validator("account_number", mode="before")
    @classmethod
    def _digits_only(cls, value):
        return value.replace(" ", "").replace("-", "") if isinstance(value, str) else value

    @field_validator("ifsc", mode="before")
    @classmethod
    def _upper(cls, value):
        return value.upper() if isinstance(value, str) else value


class AccountOut(AccountIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ---- Income ---------------------------------------------------------------


class IncomeIn(_Clean):
    name: Name
    amount: float = Field(gt=0)
    credit_day: int = Field(default=1, ge=1, le=31)
    account_id: int | None = None
    active: bool = True


class IncomeOut(IncomeIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ---- Recurring payments (EMIs, bills, money to people) --------------------


class RecurringIn(_Clean):
    name: Name
    amount: float = Field(gt=0)
    due_day: int = Field(ge=1, le=31)
    category: BillCategory = "emi"
    method: PayMethod = "auto_debit"
    account_id: int | None = None
    payee: str | None = Field(default=None, max_length=80)
    start_month: Month | None = None
    end_month: Month | None = None
    active: bool = True
    note: Note = None

    @model_validator(mode="after")
    def _check(self):
        if self.method == "send_to_person" and not self.payee:
            raise ValueError("Add the name of the person to send this to.")
        if self.start_month and self.end_month and self.end_month < self.start_month:
            raise ValueError("The last month can't be before the first month.")
        return self


class RecurringOut(RecurringIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class PaymentIn(BaseModel):
    month: Month
    paid_on: date | None = None
    amount: float | None = Field(default=None, gt=0)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    recurring_id: int
    month: str
    paid_on: date
    amount: float


# ---- Expenses -------------------------------------------------------------


class ExpenseIn(_Clean):
    amount: float = Field(gt=0)
    category: str = Field(min_length=1, max_length=40)
    note: Note = None
    spent_on: date
    account_id: int | None = None


class ExpenseOut(ExpenseIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


# ---- Savings --------------------------------------------------------------


class GoalIn(_Clean):
    name: Name
    target_amount: float = Field(gt=0)
    saved_amount: float = Field(default=0, ge=0)
    target_date: date | None = None


class GoalOut(GoalIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class ContributionIn(BaseModel):
    amount: float

    @field_validator("amount")
    @classmethod
    def _non_zero(cls, value: float) -> float:
        if value == 0:
            raise ValueError("Amount can't be zero.")
        return value


class SettingsModel(BaseModel):
    savings_mode: SavingsMode = "auto"
    savings_amount: float = Field(default=0, ge=0)
    auto_savings_percent: float = Field(default=20, ge=0, le=90)
    # The day tracking began. That month's spending budget counts only from here.
    plan_start: date | None = None


class BudgetShareIn(BaseModel):
    category: str = Field(min_length=1, max_length=40)
    percent: float = Field(ge=0, le=100)


class BudgetSharesIn(BaseModel):
    shares: list[BudgetShareIn] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def _check(self):
        names = [s.category.strip().lower() for s in self.shares]
        if len(set(names)) != len(names):
            raise ValueError("Each category can appear only once.")
        total = sum(s.percent for s in self.shares)
        if abs(total - 100) > 0.5:
            raise ValueError(f"The shares add up to {total:g}%. They must add up to 100%.")
        return self


# ---- Documents ------------------------------------------------------------


class DocumentUpdate(_Clean):
    title: str = Field(min_length=1, max_length=120)
    category: DocCategory = "other"
    expires_on: date | None = None
    account_id: int | None = None
    recurring_id: int | None = None
    note: Note = None


class DocumentOut(DocumentUpdate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    original_name: str
    content_type: str
    size: int
    uploaded_at: datetime
