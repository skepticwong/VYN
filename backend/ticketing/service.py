"""Ticketing rules. Everything that decides who gets a seat lives here."""
import secrets
from datetime import timedelta
from typing import Iterable, Optional

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import clock
from . import models
from ..payments import PaymentProvider


class TicketingError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


def now():
    return clock.now()


def get_event(db: Session, event_id: int) -> models.Event:
    event = db.get(models.Event, event_id)
    if event is None:
        raise TicketingError(404, "Event not found")
    return event


def event_status(event: models.Event) -> str:
    """draft -> scheduled -> live -> taken_down. Premieres and takedowns happen by time, no job needed."""
    t = now()
    if event.premiere_at is None:
        return "draft"
    if event.premiere_at > t:
        return "scheduled"
    if event.takedown_at is not None and event.takedown_at <= t:
        return "taken_down"
    return "live"


def get_public_event(db: Session, event_id: int, code: Optional[str]) -> models.Event:
    """An event buyers may see: live, and open or opened with its invite code."""
    event = db.get(models.Event, event_id)
    if event is None or event_status(event) != "live":
        raise TicketingError(404, "Event not found")
    if event.access == "invite" and (not code or not secrets.compare_digest(code, event.invite_code or "")):
        raise TicketingError(404, "Event not found")
    return event


def _purge_expired_holds(db: Session) -> None:
    db.execute(delete(models.SeatHold).where(models.SeatHold.expires_at <= now()))


def replace_floor_plan(db: Session, event: models.Event, plan) -> None:
    seat_ids = select(models.Seat.id).where(models.Seat.event_id == event.id)
    _purge_expired_holds(db)
    if db.scalar(select(models.Ticket.id).where(models.Ticket.seat_id.in_(seat_ids)).limit(1)):
        raise TicketingError(409, "Tickets are already sold for this event; the floor plan can no longer be replaced")
    if db.scalar(select(models.SeatHold.id).where(models.SeatHold.seat_id.in_(seat_ids)).limit(1)):
        raise TicketingError(409, "Buyers are holding seats right now; try again in a few minutes")

    keys = [s.key for s in plan.sections]
    if len(set(keys)) != len(keys):
        raise TicketingError(422, "Section keys must be unique")
    labels = [(s.row, s.number) for s in plan.seats]
    if len(set(labels)) != len(labels):
        raise TicketingError(422, "Each seat needs a unique row and number")
    unknown = {s.section for s in plan.seats} - set(keys)
    if unknown:
        raise TicketingError(422, f"Seats refer to unknown sections: {', '.join(sorted(unknown))}")

    event.seats.clear()
    event.sections.clear()
    db.flush()
    sections = {s.key: models.Section(key=s.key, name=s.name, color=s.color, price=s.price) for s in plan.sections}
    event.sections.extend(sections.values())
    for s in plan.seats:
        event.seats.append(models.Seat(row=s.row, number=s.number, x=s.x, y=s.y, section=sections[s.section],
                                       price_override=s.price, blocked=s.blocked))
    event.plan_width = plan.width
    event.plan_height = plan.height
    event.shapes = [shape.model_dump() for shape in plan.shapes]
    db.commit()


def seat_map(db: Session, event: models.Event, hold_token: Optional[str]):
    _purge_expired_holds(db)
    db.commit()
    seat_ids = select(models.Seat.id).where(models.Seat.event_id == event.id)
    holds = {h.seat_id: h for h in db.scalars(select(models.SeatHold).where(models.SeatHold.seat_id.in_(seat_ids)))}
    sold = set(db.scalars(select(models.Ticket.seat_id).where(models.Ticket.seat_id.in_(seat_ids))))
    seats, expires = [], None
    for seat in sorted(event.seats, key=lambda s: (s.row, s.number)):
        hold = holds.get(seat.id)
        if seat.id in sold:
            status = "sold"
        elif seat.blocked:
            status = "blocked"
        elif hold and hold_token and hold.hold_token == hold_token:
            status, expires = "yours", hold.expires_at
        elif hold:
            status = "held"
        else:
            status = "available"
        seats.append({"id": seat.id, "row": seat.row, "number": seat.number, "x": seat.x, "y": seat.y,
                      "section": seat.section.key, "price": seat.price, "status": status})
    return {
        "event": event,
        "width": event.plan_width,
        "height": event.plan_height,
        "shapes": event.shapes or [],
        "sections": [{"key": s.key, "name": s.name, "color": s.color, "price": s.price} for s in event.sections],
        "seats": seats,
        "hold_expires_at": expires,
    }


def hold_seats(db: Session, event: models.Event, seat_ids: Iterable[int], hold_token: Optional[str]):
    """Hold seats for one buyer. All requested seats are held, or none are."""
    seat_ids = list(dict.fromkeys(seat_ids))
    _purge_expired_holds(db)
    token = hold_token or secrets.token_urlsafe(24)

    seats = db.scalars(select(models.Seat).where(models.Seat.id.in_(seat_ids))).all()
    if len(seats) != len(seat_ids) or any(s.event_id != event.id for s in seats):
        raise TicketingError(404, "One or more seats are not part of this event")
    if any(s.blocked for s in seats):
        raise TicketingError(409, "One or more seats are not for sale")
    if db.scalar(select(models.Ticket.id).where(models.Ticket.seat_id.in_(seat_ids)).limit(1)):
        raise TicketingError(409, "One or more seats are already sold")

    mine = db.scalars(select(models.SeatHold).where(models.SeatHold.hold_token == token)).all()
    mine_ids = {h.seat_id for h in mine}
    new_ids = [i for i in seat_ids if i not in mine_ids]
    if len(mine_ids) + len(new_ids) > event.max_seats_per_order:
        raise TicketingError(409, f"You can hold at most {event.max_seats_per_order} seats")
    # One timer per buyer: seats added later expire with the first ones.
    expires = min((h.expires_at for h in mine), default=now() + timedelta(minutes=event.hold_minutes))

    for seat_id in new_ids:
        db.add(models.SeatHold(seat_id=seat_id, hold_token=token, expires_at=expires))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise TicketingError(409, "Someone else is holding one of those seats")
    return {"hold_token": token, "seat_ids": sorted(mine_ids | set(new_ids)), "expires_at": expires}


def release_seat(db: Session, hold_token: str, seat_id: int) -> None:
    db.execute(delete(models.SeatHold).where(models.SeatHold.hold_token == hold_token,
                                             models.SeatHold.seat_id == seat_id))
    db.commit()


def checkout(db: Session, event: models.Event, data, provider: PaymentProvider):
    _purge_expired_holds(db)
    holds = db.scalars(select(models.SeatHold).where(models.SeatHold.hold_token == data.hold_token)).all()
    seats = [db.get(models.Seat, h.seat_id) for h in holds]
    seats = [s for s in seats if s.event_id == event.id]
    if not seats:
        raise TicketingError(409, "Your seat hold has run out. Pick your seats again.")
    order = models.Order(event_id=event.id, hold_token=data.hold_token, buyer_name=data.buyer_name,
                         buyer_phone=data.buyer_phone, buyer_email=data.buyer_email,
                         amount=sum(s.price for s in seats), status="pending_payment", created_at=now())
    order.seats = [models.OrderSeat(seat_id=s.id, price=s.price) for s in seats]
    db.add(order)
    db.flush()
    payment = provider.create_payment(order.id, order.amount, data.buyer_phone, data.buyer_email)
    order.payment_ref = payment.ref
    db.commit()
    return {"order_id": order.id, "amount": order.amount, "payment_ref": payment.ref, "payment_url": payment.url}


def confirm_payment(db: Session, payment_ref: str, paid: bool) -> models.Order:
    """Called when the payment provider reports back. Safe to call more than once."""
    order = db.scalar(select(models.Order).where(models.Order.payment_ref == payment_ref))
    if order is None:
        raise TicketingError(404, "Unknown payment")
    if order.status != "pending_payment":
        return order

    seat_ids = [s.seat_id for s in order.seats]
    if not paid:
        order.status = "failed"
    else:
        try:
            with db.begin_nested():
                for item in order.seats:
                    db.add(models.Ticket(order_id=order.id, seat_id=item.seat_id, code=secrets.token_urlsafe(12)))
            order.status = "paid"
        except IntegrityError:
            # The hold ran out and someone else bought a seat before this payment landed.
            order.status = "needs_refund"
    db.execute(delete(models.SeatHold).where(models.SeatHold.hold_token == order.hold_token,
                                             models.SeatHold.seat_id.in_(seat_ids)))
    db.commit()
    db.refresh(order)
    return order


def order_summary(order: models.Order):
    return {"id": order.id, "status": order.status, "amount": order.amount,
            "tickets": [{"code": t.code, "row": t.seat.row, "number": t.seat.number, "section": t.seat.section.key}
                        for t in order.tickets]}


def check_in(db: Session, code: str):
    ticket = db.scalar(select(models.Ticket).where(models.Ticket.code == code))
    if ticket is None:
        raise TicketingError(404, "Ticket not found")
    if ticket.checked_in_at is not None:
        raise TicketingError(409, f"Already scanned at {ticket.checked_in_at:%H:%M}")
    ticket.checked_in_at = now()
    db.commit()
    seat = ticket.seat
    return {"code": ticket.code, "event_title": seat.event.title, "row": seat.row, "number": seat.number,
            "section": seat.section.key, "checked_in_at": ticket.checked_in_at}
