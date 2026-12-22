import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .auth import require_user
from .database import STORAGE, SessionLocal
from .migrate import upgrade_schema
from .routes import auth as auth_routes
from .routes import bills, documents, expenses, savings, setup, summary
from .seed import ensure_defaults, ensure_user, seed_if_empty

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
_prepared = threading.Lock()
_ready = False


def prepare() -> None:
    """Bring the database up to date and add the starting data. Safe to call more than once."""
    global _ready
    with _prepared:
        if _ready:
            return
        upgrade_schema()
        with SessionLocal() as db:
            ensure_user(db)
            seed_if_empty(db)
            ensure_defaults(db)
            documents.import_legacy_files(db)
        _ready = True


@asynccontextmanager
async def lifespan(_app: FastAPI):
    prepare()  # serverless hosts may skip this; api/index.py calls prepare() itself
    yield


app = FastAPI(title="Paisa Planner", version="1.2.0", lifespan=lifespan)

# Only needed if the React dev server is opened without its /api proxy.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)

# Every data route needs a logged-in user.
for router in (
    summary.router,
    setup.accounts_router,
    setup.incomes_router,
    bills.router,
    expenses.router,
    savings.goals_router,
    savings.settings_router,
    savings.budgets_router,
    documents.router,
):
    app.include_router(router, dependencies=[Depends(require_user)])


@app.get("/api/health", tags=["summary"])
def health():
    return {"ok": True, "storage": STORAGE}


# After `npm run build`, the same server also serves the installable app.
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")
