import os
import tempfile

# Point the app at a throwaway database before it is imported.
_db_dir = tempfile.mkdtemp()
os.environ["VYN_DATABASE_URL"] = f"sqlite:///{_db_dir}/test.db"
os.environ["VYN_ADMIN_TOKEN"] = "test-admin"
os.environ["VYN_PAYMENT_PROVIDER"] = "fake"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app import app  # noqa: E402
from backend.database import Base, engine  # noqa: E402

ADMIN = {"X-Admin-Token": "test-admin"}


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def event(client):
    """An event with a small floor plan: 2 VIP seats, 3 general seats, one of them blocked."""
    ev = client.post("/admin/events", headers=ADMIN, json={
        "title": "Test night", "venue_name": "Hall", "starts_at": "2027-01-10T19:00:00", "max_seats_per_order": 3,
        "premiere_at": "2026-01-01T00:00:00",
    }).json()
    plan = {
        "width": 400, "height": 300,
        "shapes": [{"kind": "stage", "x": 100, "y": 10, "w": 200, "h": 40, "label": "Stage"}],
        "sections": [{"key": "vip", "name": "VIP", "color": "#E5765C", "price": 150000},
                     {"key": "gen", "name": "General", "color": "#DFE0C3", "price": 35000}],
        "seats": [{"row": "A", "number": 1, "x": 150, "y": 100, "section": "vip"},
                  {"row": "A", "number": 2, "x": 200, "y": 100, "section": "vip", "price": 175000},
                  {"row": "B", "number": 1, "x": 150, "y": 150, "section": "gen"},
                  {"row": "B", "number": 2, "x": 200, "y": 150, "section": "gen"},
                  {"row": "B", "number": 3, "x": 250, "y": 150, "section": "gen", "blocked": True}],
    }
    r = client.put(f"/admin/events/{ev['id']}/floor-plan", headers=ADMIN, json=plan)
    assert r.status_code == 200, r.text
    seats = {f"{s['row']}{s['number']}": s["id"] for s in r.json()["seats"]}
    return {"id": ev["id"], "seats": seats}
