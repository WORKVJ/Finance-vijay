"""Pieces that matter when the app runs online."""

from datetime import datetime

from sqlalchemy import create_engine, select

from app import transfer
from app.database import STORAGE, SessionLocal, normalize_url
from app.models import Document, DocumentFile, Expense, Setting, User
from app.routes import documents


def test_host_database_links_get_the_driver():
    assert normalize_url("postgres://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalize_url("postgresql://u:p@h/db?sslmode=require") == "postgresql+psycopg://u:p@h/db?sslmode=require"
    assert normalize_url("sqlite:///x.db") == "sqlite:///x.db"


def test_summary_says_where_data_is_kept(client):
    s = client.get("/api/summary").json()
    # "local" with the SQLite file, "cloud" when the tests run against Postgres.
    assert s["server"] == {"storage": STORAGE, "max_upload_mb": 15}
    assert client.get("/api/health").json()["storage"] == STORAGE


def test_files_from_older_versions_move_into_the_database(client, tmp_path, monkeypatch):
    monkeypatch.setattr(documents, "LEGACY_DIR", tmp_path)
    (tmp_path / "old.pdf").write_bytes(b"%PDF-old")
    with SessionLocal() as db:
        doc = Document(title="Old", original_name="old.pdf", stored_name="old.pdf",
                       content_type="application/pdf", size=8, uploaded_at=datetime(2026, 1, 1))
        db.add(doc)
        db.commit()
        assert documents.import_legacy_files(db) == 1
        assert documents.import_legacy_files(db) == 0  # only once
    assert client.get(f"/api/documents/{doc.id}/file").content == b"%PDF-old"
    assert client.delete(f"/api/documents/{doc.id}").status_code == 204
    assert not (tmp_path / "old.pdf").exists()


def test_transfer_copies_everything_to_another_database(client, tmp_path, capsys):
    expense = client.post("/api/expenses", json={"amount": 99, "category": "Food", "spent_on": "2026-12-01"}).json()
    doc = client.post("/api/documents", files={"file": ("p.pdf", b"%PDF-x", "application/pdf")}).json()
    url = f"sqlite:///{tmp_path / 'cloud.db'}"

    assert transfer.main([url]) == 0
    assert transfer.main([url]) == 1  # refuses to overwrite without --replace
    assert transfer.main([url, "--replace"]) == 0

    with create_engine(url).connect() as cloud:
        assert cloud.execute(select(User.username)).scalar() == "vijay"
        assert 99 in cloud.execute(select(Expense.amount)).scalars().all()
        assert cloud.execute(select(DocumentFile.data)).scalars().all() == [b"%PDF-x"]
        assert cloud.execute(select(Setting.value).where(Setting.key == "password_is_default")).scalar() == "1"
    assert "Done." in capsys.readouterr().out
    client.delete(f"/api/expenses/{expense['id']}")
    client.delete(f"/api/documents/{doc['id']}")
