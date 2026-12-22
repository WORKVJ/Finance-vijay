"""Copy everything from this computer's database into another one, such as the
cloud database of the online app (Render or Vercel).

    cd backend
    .venv\\Scripts\\python -m app.transfer "postgresql://USER:PASSWORD@HOST/DB"

The online app fills a new database with starting data the first time it
runs, so add --replace to overwrite that:

    .venv\\Scripts\\python -m app.transfer "postgresql://..." --replace

Your login (username and password) is copied too. Logged-in devices are not.
"""

import sys

from sqlalchemy import Integer, create_engine, func, select, text

from . import models  # noqa: F401  (registers every table)
from .auth import verify_password
from .database import Base, SessionLocal, normalize_url
from .database import engine as source_engine
from .migrate import upgrade_schema
from .routes.documents import import_legacy_files
from .seed import BUILT_IN_PASSWORD

SKIP = {"login_sessions"}


def _reset_sequences(conn, tables) -> None:
    """Postgres hands out new ids from a counter; move it past the copied rows."""
    for table in tables:
        pk = list(table.primary_key.columns)
        if len(pk) != 1 or not isinstance(pk[0].type, Integer) or pk[0].autoincrement is False:
            continue
        name, column = table.name, pk[0].name
        sequence = conn.execute(text("SELECT pg_get_serial_sequence(:t, :c)"), {"t": name, "c": column}).scalar()
        if sequence:
            conn.execute(
                text(f'SELECT setval(:s, COALESCE((SELECT MAX("{column}") FROM "{name}"), 0) + 1, false)'),
                {"s": sequence},
            )


def main(argv: list[str]) -> int:
    args = [a for a in argv if not a.startswith("--")]
    replace = "--replace" in argv
    if len(args) != 1:
        print(__doc__)
        return 2

    target = create_engine(normalize_url(args[0]))
    if str(target.url) == str(source_engine.url):
        print("That is this computer's own database. Give the cloud database's link.")
        return 2

    # Bring the local copy up to date first (and pull in files saved by older versions).
    upgrade_schema()
    with SessionLocal() as db:
        import_legacy_files(db)

    tables = [t for t in Base.metadata.sorted_tables if t.name not in SKIP]
    Base.metadata.create_all(target)

    with source_engine.connect() as src, target.begin() as dst:
        filled = [t.name for t in tables if dst.execute(select(func.count()).select_from(t)).scalar()]
        if filled and not replace:
            print(f"The target database already has data ({', '.join(filled)}).")
            print("Run again with --replace to overwrite it with this computer's data.")
            return 1

        for table in reversed(Base.metadata.sorted_tables):
            dst.execute(table.delete())
        for table in tables:
            rows = [dict(row._mapping) for row in src.execute(select(table))]
            if rows:
                dst.execute(table.insert(), rows)
            print(f"  {table.name:<20} {len(rows):>5} rows")

        if target.dialect.name == "postgresql":
            _reset_sequences(dst, tables)

        # Online, the app warns until the simple starting password is changed.
        users = src.execute(select(models.User)).all()
        if any(verify_password(BUILT_IN_PASSWORD, u.password_hash) for u in users):
            dst.execute(models.Setting.__table__.insert(), [{"key": "password_is_default", "value": "1"}])

    print("Done. Log in online with the same username and password you use here.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
