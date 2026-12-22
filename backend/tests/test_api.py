def test_seeded_plan(client):
    s = client.get("/api/summary", params={"date": "2026-12-02"}).json()
    assert s["income"] == 40000
    assert s["fixed"] == 5375 + 8025 + 3500 + 2000
    assert s["savings"] == {"mode": "auto", "target": 8000, "suggested": 8000, "percent": 20}
    assert s["spendable"] == 40000 - 18900 - 8000
    statuses = {d["name"]: d["status"] for d in s["dues"]}
    assert statuses == {"Phone": "overdue", "Scooter EMI": "due_soon",
                        "Bike EMI": "due_soon", "Slice": "due_soon"}
    needs = {n["account_name"]: n["amount"] for n in s["account_needs"]}
    assert needs == {"Kotak Bank": 8025, "HDFC Bank": 5375}


def test_expense_moves_daily_limit(client):
    r = client.post("/api/expenses", json={"amount": 500, "category": "Food",
                                           "spent_on": "2026-12-02"})
    assert r.status_code == 201
    today = client.get("/api/summary", params={"date": "2026-12-02"}).json()
    assert today["spent_today"] == 500
    tomorrow = client.get("/api/summary", params={"date": "2026-12-03"}).json()
    assert tomorrow["daily"]["limit_today"] == round((13100 - 500) / 29, 2)


def test_mark_paid_and_undo(client):
    phone = next(r for r in client.get("/api/recurring").json() if r["name"] == "Phone")
    r = client.post(f"/api/recurring/{phone['id']}/payments",
                    json={"month": "2026-12", "paid_on": "2026-12-02"})
    assert r.status_code == 201
    s = client.get("/api/summary", params={"date": "2026-12-02"}).json()
    assert next(d for d in s["dues"] if d["name"] == "Phone")["status"] == "paid"
    assert s["fixed_paid"] == 3500

    assert client.delete(f"/api/recurring/{phone['id']}/payments/2026-12").status_code == 204
    s = client.get("/api/summary", params={"date": "2026-12-02"}).json()
    assert next(d for d in s["dues"] if d["name"] == "Phone")["status"] == "overdue"


def test_send_to_person_needs_payee(client):
    r = client.post("/api/recurring", json={"name": "Loan", "amount": 100, "due_day": 1,
                                            "method": "send_to_person"})
    assert r.status_code == 422


def test_manual_savings_setting(client):
    r = client.put("/api/settings", json={"savings_mode": "manual", "savings_amount": 5000,
                                          "auto_savings_percent": 20})
    assert r.json()["savings_mode"] == "manual"
    s = client.get("/api/summary", params={"date": "2026-12-10"}).json()
    assert s["savings"]["target"] == 5000
    assert s["spendable"] == 40000 - 18900 - 5000


def test_deleting_account_keeps_bills(client):
    accounts = client.get("/api/accounts").json()
    hdfc = next(a for a in accounts if a["name"] == "HDFC Bank")
    assert client.delete(f"/api/accounts/{hdfc['id']}").status_code == 204
    bike = next(r for r in client.get("/api/recurring").json() if r["name"] == "Bike EMI")
    assert bike["account_id"] is None


def test_goal_contribution(client):
    goal = client.post("/api/goals", json={"name": "Emergency fund", "target_amount": 50000}).json()
    g = client.post(f"/api/goals/{goal['id']}/contribute", json={"amount": 2000}).json()
    assert g["saved_amount"] == 2000
    g = client.post(f"/api/goals/{goal['id']}/contribute", json={"amount": -5000}).json()
    assert g["saved_amount"] == 0
