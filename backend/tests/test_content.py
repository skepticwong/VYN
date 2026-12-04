from datetime import timedelta

from backend import clock

from .conftest import ADMIN


def _mk(client, path, body):
    r = client.post(f"/admin/{path}", headers=ADMIN, json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_event_premiere_and_takedown_by_time(client, monkeypatch):
    t = clock.now()
    ev = _mk(client, "events", {"title": "Premiere", "venue_name": "Hall", "starts_at": "2027-02-01T19:00:00",
                                "teaser": "Something drops Friday", "premiere_at": (t + timedelta(hours=2)).isoformat(),
                                "takedown_at": (t + timedelta(hours=26)).isoformat()})
    assert ev["status"] == "scheduled"
    assert client.get("/events").json() == []
    assert client.get(f"/events/{ev['id']}").status_code == 404
    assert client.get("/premieres/next").json()["teaser"] == "Something drops Friday"

    monkeypatch.setattr(clock, "now", lambda: t + timedelta(hours=3))
    assert [e["id"] for e in client.get("/events").json()] == [ev["id"]]
    assert client.get(f"/events/{ev['id']}").status_code == 200

    monkeypatch.setattr(clock, "now", lambda: t + timedelta(hours=27))
    assert client.get("/events").json() == []
    assert client.get(f"/events/{ev['id']}").status_code == 404


def test_manual_takedown(client):
    ev = _mk(client, "events", {"title": "Now", "venue_name": "Hall", "starts_at": "2027-02-01T19:00:00",
                                "premiere_at": "2026-01-01T00:00:00"})
    assert client.get(f"/events/{ev['id']}").status_code == 200
    r = client.post(f"/admin/events/{ev['id']}/take-down", headers=ADMIN).json()
    assert r["status"] == "taken_down"
    assert client.get(f"/events/{ev['id']}").status_code == 404


def test_invite_only_event_needs_its_code(client):
    ev = _mk(client, "events", {"title": "Private dinner", "venue_name": "Gallery", "starts_at": "2027-02-01T19:00:00",
                                "premiere_at": "2026-01-01T00:00:00", "access": "invite", "invite_code": "mango"})
    assert client.get("/events").json() == []
    assert client.get(f"/events/{ev['id']}").status_code == 404
    assert client.get(f"/events/{ev['id']}?code=wrong").status_code == 404
    assert client.get(f"/events/{ev['id']}?code=mango").status_code == 200
    assert client.get(f"/events/{ev['id']}/seat-map?code=mango").status_code == 200


def test_drop_products_hidden_until_release(client, monkeypatch):
    t = clock.now()
    c = _mk(client, "collaborators", {"name": "Designer", "discipline": "fashion"})
    drop = _mk(client, "drops", {"name": "Drop 1", "release_at": (t + timedelta(days=1)).isoformat(),
                                 "collaborator_id": c["id"]})
    p = _mk(client, "products", {"title": "Jacket", "category": "fashion", "price": 90000, "stock": 2,
                                 "sizes": ["S", "M"], "drop_id": drop["id"], "collaborator_id": c["id"]})
    assert client.get("/products").json() == []
    assert client.get(f"/products/{p['id']}").status_code == 404
    assert client.get("/drops").json()[0]["id"] == drop["id"]  # upcoming drop still listed for a countdown
    monkeypatch.setattr(clock, "now", lambda: t + timedelta(days=2))
    got = client.get(f"/products/{p['id']}").json()
    assert got["collaborator"]["name"] == "Designer"


def _product(client, stock=2):
    return _mk(client, "products", {"title": "Painting", "category": "art", "price": 250000, "stock": stock})


def test_shop_checkout_and_payment_takes_stock(client):
    p = _product(client)
    co = client.post("/shop/checkout", json={"items": [{"product_id": p["id"], "quantity": 2}],
                                             "buyer_name": "Thoko", "buyer_phone": "0999000111"}).json()
    assert co["amount"] == 500000
    order = client.post(f"/payments/fake/{co['payment_ref']}/complete").json()
    assert order["status"] == "paid"
    assert client.get(f"/products/{p['id']}").json()["stock"] == 0
    assert client.get(f"/shop/orders/{co['order_id']}?key={co['access_key']}").json()["status"] == "paid"
    assert client.get(f"/shop/orders/{co['order_id']}?key=nope").status_code == 404
    # Admin can mark it fulfilled.
    r = client.put(f"/admin/shop-orders/{co['order_id']}", headers=ADMIN, json={"status": "fulfilled"})
    assert r.json()["status"] == "fulfilled"


def test_shop_refuses_more_than_stock_and_missing_size(client):
    p = _product(client, stock=1)
    r = client.post("/shop/checkout", json={"items": [{"product_id": p["id"], "quantity": 2}],
                                            "buyer_name": "A", "buyer_phone": "0999000111"})
    assert r.status_code == 409
    f = _mk(client, "products", {"title": "Dress", "category": "fashion", "price": 1, "stock": 3, "sizes": ["M"]})
    r = client.post("/shop/checkout", json={"items": [{"product_id": f["id"]}], "buyer_name": "A", "buyer_phone": "0999000111"})
    assert r.status_code == 422


def test_last_piece_paid_twice_flags_refund(client):
    p = _product(client, stock=1)
    body = {"items": [{"product_id": p["id"]}], "buyer_name": "A", "buyer_phone": "0999000111"}
    a = client.post("/shop/checkout", json=body).json()
    b = client.post("/shop/checkout", json=body).json()
    assert client.post(f"/payments/fake/{a['payment_ref']}/complete").json()["status"] == "paid"
    assert client.post(f"/payments/fake/{b['payment_ref']}/complete").json()["status"] == "needs_refund"
    assert client.get(f"/products/{p['id']}").json()["stock"] == 0


def test_posts_publish_by_time(client):
    t = clock.now()
    _mk(client, "posts", {"kind": "poem", "title": "Draft", "author": "A"})
    _mk(client, "posts", {"kind": "poem", "title": "Later", "author": "A", "publish_at": (t + timedelta(days=1)).isoformat()})
    live = _mk(client, "posts", {"kind": "article", "title": "Live", "author": "B", "publish_at": (t - timedelta(days=1)).isoformat()})
    assert [p["id"] for p in client.get("/posts").json()] == [live["id"]]
    assert client.get("/posts?kind=poem").json() == []


def test_admin_crud_needs_token(client):
    assert client.get("/admin/products").status_code == 403
    assert client.post("/admin/posts", json={"kind": "poem", "title": "x", "author": "y"}).status_code == 403
