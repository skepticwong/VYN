from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..auth import require_admin
from ..database import get_db
from ..payments import PaymentProvider, get_provider
from . import models, schemas, service

router = APIRouter(tags=["ticketing"])


def _run(fn, *args):
    try:
        return fn(*args)
    except service.TicketingError as e:
        raise HTTPException(status_code=e.status, detail=e.detail)


# --- Admin: events and floor plans -------------------------------------------

def _admin_event(db: Session, event: models.Event):
    seat_ids = select(models.Seat.id).where(models.Seat.event_id == event.id)
    capacity = db.scalar(select(func.count()).select_from(models.Seat).where(models.Seat.event_id == event.id,
                                                                            models.Seat.blocked.is_(False)))
    sold = db.scalar(select(func.count()).select_from(models.Ticket).where(models.Ticket.seat_id.in_(seat_ids)))
    revenue = db.scalar(select(func.coalesce(func.sum(models.Order.amount), 0)).where(
        models.Order.event_id == event.id, models.Order.status == "paid"))
    data = schemas.AdminEventOut.model_validate(event, from_attributes=True).model_dump()
    data.update(status=service.event_status(event), capacity=capacity, sold=sold, revenue=revenue)
    return data


@router.post("/admin/events", response_model=schemas.AdminEventOut, dependencies=[Depends(require_admin)])
def create_event(data: schemas.EventCreate, db: Session = Depends(get_db)):
    event = models.Event(**data.model_dump(), shapes=[])
    db.add(event)
    db.commit()
    db.refresh(event)
    return _admin_event(db, event)


@router.get("/admin/events", response_model=List[schemas.AdminEventOut], dependencies=[Depends(require_admin)])
def list_events(db: Session = Depends(get_db)):
    return [_admin_event(db, e) for e in db.scalars(select(models.Event).order_by(models.Event.starts_at.desc()))]


@router.put("/admin/events/{event_id}", response_model=schemas.AdminEventOut, dependencies=[Depends(require_admin)])
def update_event(event_id: int, data: schemas.EventCreate, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    for k, v in data.model_dump().items():
        setattr(event, k, v)
    db.commit()
    return _admin_event(db, event)


@router.post("/admin/events/{event_id}/take-down", response_model=schemas.AdminEventOut,
             dependencies=[Depends(require_admin)])
def take_down(event_id: int, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    event.takedown_at = service.now()
    db.commit()
    return _admin_event(db, event)


@router.get("/admin/events/{event_id}/seat-map", response_model=schemas.SeatMapOut,
            dependencies=[Depends(require_admin)])
def admin_seat_map(event_id: int, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    return service.seat_map(db, event, None)


@router.put("/admin/events/{event_id}/floor-plan", response_model=schemas.SeatMapOut,
            dependencies=[Depends(require_admin)])
def put_floor_plan(event_id: int, plan: schemas.FloorPlanIn, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    _run(service.replace_floor_plan, db, event, plan)
    return service.seat_map(db, event, None)


@router.post("/admin/tickets/{code}/check-in", response_model=schemas.CheckInOut,
             dependencies=[Depends(require_admin)])
def check_in(code: str, db: Session = Depends(get_db)):
    return _run(service.check_in, db, code)


# --- Buyers ------------------------------------------------------------------

@router.get("/events", response_model=List[schemas.PublicEventOut])
def list_public_events(db: Session = Depends(get_db)):
    """Live, open events. Invite-only events never appear in lists."""
    events = db.scalars(select(models.Event).where(models.Event.access == "open").order_by(models.Event.starts_at)).all()
    return [e for e in events if service.event_status(e) == "live"]


@router.get("/premieres/next", response_model=Optional[schemas.TeaserOut])
def next_premiere(db: Session = Depends(get_db)):
    """The next scheduled premiere: only its time and teaser line, never the details."""
    t = service.now()
    event = db.scalars(select(models.Event).where(models.Event.premiere_at > t, models.Event.access == "open")
                       .order_by(models.Event.premiere_at).limit(1)).first()
    return {"premiere_at": event.premiere_at, "teaser": event.teaser} if event else None


@router.get("/events/{event_id}", response_model=schemas.PublicEventOut)
def get_public_event(event_id: int, code: Optional[str] = None, db: Session = Depends(get_db)):
    return _run(service.get_public_event, db, event_id, code)


@router.get("/events/{event_id}/seat-map", response_model=schemas.SeatMapOut)
def get_seat_map(event_id: int, hold_token: Optional[str] = None, code: Optional[str] = None,
                 db: Session = Depends(get_db)):
    event = _run(service.get_public_event, db, event_id, code)
    return service.seat_map(db, event, hold_token)


@router.post("/events/{event_id}/holds", response_model=schemas.HoldOut)
def hold(event_id: int, data: schemas.HoldIn, code: Optional[str] = None, db: Session = Depends(get_db)):
    event = _run(service.get_public_event, db, event_id, code)
    return _run(service.hold_seats, db, event, data.seat_ids, data.hold_token)


@router.delete("/holds/{hold_token}/seats/{seat_id}", status_code=204)
def release(hold_token: str, seat_id: int, db: Session = Depends(get_db)):
    service.release_seat(db, hold_token, seat_id)


@router.post("/events/{event_id}/checkout", response_model=schemas.CheckoutOut)
def checkout(event_id: int, data: schemas.CheckoutIn, code: Optional[str] = None, db: Session = Depends(get_db),
             provider: PaymentProvider = Depends(get_provider)):
    event = _run(service.get_public_event, db, event_id, code)
    return _run(service.checkout, db, event, data, provider)


@router.get("/orders/{order_id}", response_model=schemas.OrderOut)
def get_order(order_id: int, hold_token: str, db: Session = Depends(get_db)):
    order = db.get(models.Order, order_id)
    if order is None or order.hold_token != hold_token:
        raise HTTPException(status_code=404, detail="Order not found")
    return service.order_summary(order)
