from datetime import timedelta

from backend.ticketing import service

from .conftest import ADMIN


def _statuses(client, event_id, token=None):
    url = f"/events/{event_id}/seat-map" + (f"?hold_token={token}" if token else "")
    return {f"{s['row']}{s['number']}": s["status"] for s in client.get(url).json()["seats"]}


def _buy(client, event, seats, name="Chikondi"):
    hold = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [event["seats"][s] for s in seats]}).json()
    co = client.post(f"/events/{event['id']}/checkout", json={
        "hold_token": hold["hold_token"], "buyer_name": name, "buyer_phone": "0991234567"}).json()
    return hold, co


def test_floor_plan_and_prices(client, event):
    m = client.get(f"/events/{event['id']}/seat-map").json()
    prices = {f"{s['row']}{s['number']}": s["price"] for s in m["seats"]}
    assert prices == {"A1": 150000, "A2": 175000, "B1": 35000, "B2": 35000, "B3": 35000}
    assert _statuses(client, event["id"])["B3"] == "blocked"
    assert m["shapes"][0]["kind"] == "stage"


def test_admin_routes_need_token(client):
    r = client.post("/admin/events", json={"title": "x", "venue_name": "y", "starts_at": "2027-01-01T00:00:00"})
    assert r.status_code == 403


def test_hold_shows_as_yours_and_held_to_others(client, event):
    hold = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [event["seats"]["A1"]]}).json()
    assert _statuses(client, event["id"], hold["hold_token"])["A1"] == "yours"
    assert _statuses(client, event["id"])["A1"] == "held"


def test_two_buyers_cannot_hold_the_same_seat(client, event):
    seat = event["seats"]["A1"]
    assert client.post(f"/events/{event['id']}/holds", json={"seat_ids": [seat]}).status_code == 200
    r = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [seat, event["seats"]["A2"]]})
    assert r.status_code == 409
    # All or nothing: A2 was not held by the failed request.
    assert _statuses(client, event["id"])["A2"] == "available"


def test_blocked_seat_and_limit(client, event):
    s = event["seats"]
    assert client.post(f"/events/{event['id']}/holds", json={"seat_ids": [s["B3"]]}).status_code == 409
    hold = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [s["A1"], s["A2"], s["B1"]]}).json()
    r = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [s["B2"]], "hold_token": hold["hold_token"]})
    assert r.status_code == 409 and "at most 3" in r.json()["detail"]


def test_adding_seats_keeps_one_timer(client, event):
    s = event["seats"]
    first = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [s["A1"]]}).json()
    second = client.post(f"/events/{event['id']}/holds",
                         json={"seat_ids": [s["A2"]], "hold_token": first["hold_token"]}).json()
    assert second["expires_at"] == first["expires_at"]
    assert second["seat_ids"] == sorted([s["A1"], s["A2"]])


def test_expired_hold_frees_the_seat(client, event, monkeypatch):
    seat = event["seats"]["A1"]
    client.post(f"/events/{event['id']}/holds", json={"seat_ids": [seat]})
    later = service.now() + timedelta(minutes=11)
    monkeypatch.setattr(service, "now", lambda: later)
    assert _statuses(client, event["id"])["A1"] == "available"
    assert client.post(f"/events/{event['id']}/holds", json={"seat_ids": [seat]}).status_code == 200


def test_release_seat(client, event):
    hold = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [event["seats"]["A1"]]}).json()
    assert client.delete(f"/holds/{hold['hold_token']}/seats/{event['seats']['A1']}").status_code == 204
    assert _statuses(client, event["id"])["A1"] == "available"


def test_full_purchase_issues_tickets_and_marks_sold(client, event):
    hold, co = _buy(client, event, ["A2", "B1"])
    assert co["amount"] == 175000 + 35000
    order = client.post(f"/payments/fake/{co['payment_ref']}/complete").json()
    assert order["status"] == "paid" and len(order["tickets"]) == 2
    st = _statuses(client, event["id"])
    assert st["A2"] == "sold" and st["B1"] == "sold"
    assert client.post(f"/events/{event['id']}/holds", json={"seat_ids": [event["seats"]["A2"]]}).status_code == 409
    # The buyer can see their order with their hold token, nobody else can.
    assert client.get(f"/orders/{co['order_id']}?hold_token={hold['hold_token']}").json()["status"] == "paid"
    assert client.get(f"/orders/{co['order_id']}?hold_token=wrong").status_code == 404


def test_payment_callback_is_idempotent(client, event):
    _, co = _buy(client, event, ["A1"])
    first = client.post(f"/payments/fake/{co['payment_ref']}/complete").json()
    again = client.post(f"/payments/fake/{co['payment_ref']}/complete").json()
    assert first["tickets"] == again["tickets"]


def test_failed_payment_frees_seats(client, event):
    _, co = _buy(client, event, ["A1"])
    order = client.post(f"/payments/fake/{co['payment_ref']}/complete?paid=false").json()
    assert order["status"] == "failed" and order["tickets"] == []
    assert _statuses(client, event["id"])["A1"] == "available"


def test_checkout_after_hold_expired_is_refused(client, event, monkeypatch):
    hold = client.post(f"/events/{event['id']}/holds", json={"seat_ids": [event["seats"]["A1"]]}).json()
    later = service.now() + timedelta(minutes=11)
    monkeypatch.setattr(service, "now", lambda: later)
    r = client.post(f"/events/{event['id']}/checkout", json={
        "hold_token": hold["hold_token"], "buyer_name": "Tawonga", "buyer_phone": "0881234567"})
    assert r.status_code == 409


def test_late_payment_for_a_seat_sold_meanwhile_needs_refund(client, event, monkeypatch):
    # Buyer 1 starts paying, then their hold runs out.
    _, co1 = _buy(client, event, ["A1"], "Slow")
    later = service.now() + timedelta(minutes=11)
    monkeypatch.setattr(service, "now", lambda: later)
    # Buyer 2 grabs and pays for the same seat.
    _, co2 = _buy(client, event, ["A1"], "Fast")
    assert client.post(f"/payments/fake/{co2['payment_ref']}/complete").json()["status"] == "paid"
    # Buyer 1's money arrives late: no second ticket, the order is flagged for a refund.
    late = client.post(f"/payments/fake/{co1['payment_ref']}/complete").json()
    assert late["status"] == "needs_refund" and late["tickets"] == []


def test_check_in_works_once(client, event):
    _, co = _buy(client, event, ["B1"])
    code = client.post(f"/payments/fake/{co['payment_ref']}/complete").json()["tickets"][0]["code"]
    first = client.post(f"/admin/tickets/{code}/check-in", headers=ADMIN)
    assert first.status_code == 200 and first.json()["row"] == "B"
    assert client.post(f"/admin/tickets/{code}/check-in", headers=ADMIN).status_code == 409
    assert client.post("/admin/tickets/nope/check-in", headers=ADMIN).status_code == 404


def test_floor_plan_locked_once_tickets_sold(client, event):
    _, co = _buy(client, event, ["B1"])
    client.post(f"/payments/fake/{co['payment_ref']}/complete")
    plan = {"width": 10, "height": 10, "sections": [{"key": "g", "name": "G", "color": "#000", "price": 1}],
            "seats": [{"row": "A", "number": 1, "x": 1, "y": 1, "section": "g"}]}
    assert client.put(f"/admin/events/{event['id']}/floor-plan", headers=ADMIN, json=plan).status_code == 409


def test_floor_plan_validation(client, event):
    plan = {"width": 10, "height": 10, "sections": [{"key": "g", "name": "G", "color": "#000", "price": 1}],
            "seats": [{"row": "A", "number": 1, "x": 1, "y": 1, "section": "missing"}]}
    r = client.put(f"/admin/events/{event['id']}/floor-plan", headers=ADMIN, json=plan)
    assert r.status_code == 422 and "unknown sections" in r.json()["detail"]
