"""Bank details, balances, category budgets and documents."""

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import DocumentFile

PDF = b"%PDF-1.4\n% test file\n"


def test_bank_details_are_cleaned_and_checked(client):
    r = client.post("/api/accounts", json={
        "name": "SBI Savings", "bank_name": "State Bank of India", "account_number": "3012 3456 7890",
        "ifsc": "sbin0001234", "account_type": "savings", "upi_id": "vijay@oksbi", "balance": 12000,
    })
    assert r.status_code == 201, r.text
    acc = r.json()
    assert acc["account_number"] == "301234567890"
    assert acc["ifsc"] == "SBIN0001234"

    bad = client.post("/api/accounts", json={"name": "X", "ifsc": "SBI123"})
    assert bad.status_code == 422
    assert client.delete(f"/api/accounts/{acc['id']}").status_code == 204


def test_low_balance_warns_before_auto_debit(client):
    kotak = next(a for a in client.get("/api/accounts").json() if a["name"] == "Kotak Bank")
    client.put(f"/api/accounts/{kotak['id']}", json={**kotak, "balance": 5000, "balance_updated_on": "2026-12-01"})
    s = client.get("/api/summary", params={"date": "2026-12-01"}).json()
    need = next(n for n in s["account_needs"] if n["account_name"] == "Kotak Bank")
    assert need["shortfall"] == 8025 - 5000
    assert any("Kotak Bank is ₹3,025 short" in a["text"] for a in s["alerts"])


def test_category_budget_shares(client):
    shares = client.get("/api/budgets").json()
    assert round(sum(s["percent"] for s in shares)) == 100
    bad = client.put("/api/budgets", json={"shares": [{"category": "Food", "percent": 50}]})
    assert bad.status_code == 422
    ok = client.put("/api/budgets", json={"shares": [{"category": "Food", "percent": 70},
                                                     {"category": "Fuel", "percent": 30}]})
    assert [s["category"] for s in ok.json()] == ["Food", "Fuel"]
    client.put("/api/budgets", json={"shares": shares})  # restore


def test_document_upload_view_and_delete(client):
    r = client.post("/api/documents", data={"title": "Bike loan agreement", "category": "loan",
                                            "expires_on": "2026-12-20"},
                    files={"file": ("loan.pdf", PDF, "application/pdf")})
    assert r.status_code == 201, r.text
    doc = r.json()
    assert doc["size"] == len(PDF) and doc["content_type"] == "application/pdf"

    f = client.get(f"/api/documents/{doc['id']}/file")
    assert f.status_code == 200 and f.content == PDF
    assert f.headers["x-content-type-options"] == "nosniff"
    assert f.headers["content-disposition"].startswith("inline")

    s = client.get("/api/summary", params={"date": "2026-12-10"}).json()
    assert s["documents_expiring"][0]["title"] == "Bike loan agreement"

    assert client.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert client.get(f"/api/documents/{doc['id']}/file").status_code == 404
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(DocumentFile)) == 0


def test_document_names_with_other_scripts_download(client):
    r = client.post("/api/documents", files={"file": ("ആധാർ card.pdf", PDF, "application/pdf")})
    assert r.status_code == 201, r.text
    f = client.get(f"/api/documents/{r.json()['id']}/file", params={"download": True})
    assert f.headers["content-disposition"].startswith("attachment; filename*=utf-8''")
    client.delete(f"/api/documents/{r.json()['id']}")


def test_document_upload_rejects_wrong_files(client):
    fake = client.post("/api/documents", files={"file": ("aadhaar.pdf", b"<html>hi</html>", "application/pdf")})
    assert fake.status_code == 400
    exe = client.post("/api/documents", files={"file": ("tool.exe", b"MZ....", "application/octet-stream")})
    assert exe.status_code == 400
    assert client.get("/api/documents").json() == []


def test_documents_need_login():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as anon:
        assert anon.get("/api/documents").status_code == 401
        assert anon.get("/api/documents/1/file").status_code == 401
