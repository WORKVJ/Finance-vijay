from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class Account(Base):
    """A bank account, wallet or card that money moves through."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    kind: Mapped[str] = mapped_column(String(20), default="bank")
    note: Mapped[str | None] = mapped_column(String(200), default=None)
    # Bank details. Never store PINs, passwords or CVVs.
    bank_name: Mapped[str | None] = mapped_column(String(80), default=None)
    holder_name: Mapped[str | None] = mapped_column(String(80), default=None)
    account_number: Mapped[str | None] = mapped_column(String(34), default=None)
    ifsc: Mapped[str | None] = mapped_column(String(11), default=None)
    branch: Mapped[str | None] = mapped_column(String(120), default=None)
    account_type: Mapped[str | None] = mapped_column(String(20), default=None)
    upi_id: Mapped[str | None] = mapped_column(String(80), default=None)
    balance: Mapped[float | None] = mapped_column(Float, default=None)
    balance_updated_on: Mapped[date | None] = mapped_column(Date, default=None)


class Income(Base):
    """Money that arrives every month, such as salary."""

    __tablename__ = "incomes"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    amount: Mapped[float] = mapped_column(Float)
    credit_day: Mapped[int] = mapped_column(Integer, default=1)
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), default=None
    )
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class Recurring(Base):
    """A fixed monthly payment: an EMI, a bill, or money owed to a person."""

    __tablename__ = "recurring_payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    amount: Mapped[float] = mapped_column(Float)
    due_day: Mapped[int] = mapped_column(Integer)
    category: Mapped[str] = mapped_column(String(20), default="emi")
    method: Mapped[str] = mapped_column(String(20), default="auto_debit")
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), default=None
    )
    payee: Mapped[str | None] = mapped_column(String(80), default=None)
    start_month: Mapped[str | None] = mapped_column(String(7), default=None)  # YYYY-MM
    end_month: Mapped[str | None] = mapped_column(String(7), default=None)  # YYYY-MM
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    note: Mapped[str | None] = mapped_column(String(200), default=None)


class PaymentRecord(Base):
    """Marks one recurring payment as done for one month."""

    __tablename__ = "payment_records"
    __table_args__ = (UniqueConstraint("recurring_id", "month"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    recurring_id: Mapped[int] = mapped_column(
        ForeignKey("recurring_payments.id", ondelete="CASCADE"), index=True
    )
    month: Mapped[str] = mapped_column(String(7))
    paid_on: Mapped[date] = mapped_column(Date)
    amount: Mapped[float] = mapped_column(Float)


class Expense(Base):
    """Day-to-day spending: food, fuel, shopping and so on."""

    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(primary_key=True)
    amount: Mapped[float] = mapped_column(Float)
    category: Mapped[str] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(String(200), default=None)
    spent_on: Mapped[date] = mapped_column(Date, index=True)
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), default=None
    )


class SavingsGoal(Base):
    __tablename__ = "savings_goals"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(80))
    target_amount: Mapped[float] = mapped_column(Float)
    saved_amount: Mapped[float] = mapped_column(Float, default=0)
    target_date: Mapped[date | None] = mapped_column(Date, default=None)


class Setting(Base):
    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(50), primary_key=True)
    value: Mapped[str] = mapped_column(String(200))


class BudgetShare(Base):
    """What percent of the month's spending money each expense category gets."""

    __tablename__ = "budget_shares"

    category: Mapped[str] = mapped_column(String(40), primary_key=True)
    percent: Mapped[float] = mapped_column(Float)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Document(Base):
    """An uploaded file: ID proofs, loan papers, insurance, payslips."""

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(30), default="other")
    original_name: Mapped[str] = mapped_column(String(200))
    stored_name: Mapped[str] = mapped_column(String(80), unique=True)
    content_type: Mapped[str] = mapped_column(String(100))
    size: Mapped[int] = mapped_column(Integer)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime)
    expires_on: Mapped[date | None] = mapped_column(Date, default=None)
    account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="SET NULL"), default=None
    )
    recurring_id: Mapped[int | None] = mapped_column(
        ForeignKey("recurring_payments.id", ondelete="SET NULL"), default=None
    )
    note: Mapped[str | None] = mapped_column(String(200), default=None)


class DocumentFile(Base):
    """The bytes of an uploaded file, kept in the database so they survive
    redeploys on hosts that wipe their disks. Separate from Document so that
    listing documents never loads the files."""

    __tablename__ = "document_files"

    document_id: Mapped[int] = mapped_column(
        ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True, autoincrement=False
    )
    data: Mapped[bytes] = mapped_column(LargeBinary)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(40), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))


class LoginSession(Base):
    """One logged-in device. Only a hash of the cookie token is stored."""

    __tablename__ = "login_sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
