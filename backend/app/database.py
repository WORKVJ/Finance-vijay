"""Where the data lives.

On this computer: a SQLite file in backend/data. Online (Render, Vercel): the
Postgres database named by the DATABASE_URL setting, because those hosts wipe
their own disks on every deploy.
"""

import os
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker
from sqlalchemy.pool import NullPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
ON_VERCEL = bool(os.environ.get("VERCEL"))
ON_RENDER = bool(os.environ.get("RENDER"))
HOSTED = ON_VERCEL or ON_RENDER


def normalize_url(url: str) -> str:
    """Hosts hand out postgres:// links; SQLAlchemy needs the driver spelled out."""
    url = url.strip()
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


if os.environ.get("DATABASE_URL", "").strip():
    DATABASE_URL = normalize_url(os.environ["DATABASE_URL"])
    DB_PATH = None
else:
    # Vercel only lets a function write to /tmp, which is emptied now and then.
    default = Path("/tmp/finance.db") if ON_VERCEL else BACKEND_DIR / "data" / "finance.db"
    DB_PATH = Path(os.environ.get("FINANCE_DB_PATH", default))
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    DATABASE_URL = f"sqlite:///{DB_PATH}"

IS_SQLITE = DATABASE_URL.startswith("sqlite")

# "local": a file on this computer. "cloud": a database or disk that survives
# redeploys. "temporary": a hosted app without one, so data will be lost.
if not IS_SQLITE:
    STORAGE = "cloud"
elif not HOSTED:
    STORAGE = "local"
elif ON_RENDER and os.environ.get("FINANCE_DB_PATH"):
    STORAGE = "cloud"  # a Render disk, mounted where FINANCE_DB_PATH points
else:
    STORAGE = "temporary"

if IS_SQLITE:
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _enable_foreign_keys(dbapi_conn, _record):
        # SQLite ignores ON DELETE rules unless this is switched on per connection.
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()
else:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        # A serverless function may be frozen between requests: don't hold connections.
        **({"poolclass": NullPool} if ON_VERCEL else {"pool_size": 3, "max_overflow": 2, "pool_recycle": 300}),
    )

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
