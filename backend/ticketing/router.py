import os
from typing import List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from . import models, schemas, service
from .payments import PaymentProvider, get_provider

router = APIRouter(tags=["ticketing"])


def require_admin(x_admin_token: Optional[str] = Header(None)):
    if x_admin_token != os.getenv("VYN_ADMIN_TOKEN", "secret-admin-token"):
        raise HTTPException(status_code=403, detail="Admin token required")


def _run(fn, *args):
    try:
        return fn(*args)
    except service.TicketingError as e:
        raise HTTPException(status_code=e.status, detail=e.detail)


# --- Admin: events and floor plans -------------------------------------------

@router.post("/admin/events", response_model=schemas.EventOut, dependencies=[Depends(require_admin)])
def create_event(data: schemas.EventCreate, db: Session = Depends(get_db)):
    event = models.Event(**data.model_dump(), shapes=[])
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("/admin/events", response_model=List[schemas.EventOut], dependencies=[Depends(require_admin)])
def list_events(db: Session = Depends(get_db)):
    return db.scalars(select(models.Event).order_by(models.Event.starts_at)).all()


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

@router.get("/events/{event_id}/seat-map", response_model=schemas.SeatMapOut)
def get_seat_map(event_id: int, hold_token: Optional[str] = None, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    return service.seat_map(db, event, hold_token)


@router.post("/events/{event_id}/holds", response_model=schemas.HoldOut)
def hold(event_id: int, data: schemas.HoldIn, db: Session = Depends(get_db)):
    event = _run(service.get_event, db, event_id)
    return _run(service.hold_seats, db, event, data.seat_ids, data.hold_token)


@router.delete("/holds/{hold_token}/seats/{seat_id}", status_code=204)
def release(hold_token: str, seat_id: int, db: Session = Depends(get_db)):
    service.release_seat(db, hold_token, seat_id)


@router.post("/events/{event_id}/checkout", response_model=schemas.CheckoutOut)
def checkout(event_id: int, data: schemas.CheckoutIn, db: Session = Depends(get_db),
             provider: PaymentProvider = Depends(get_provider)):
    event = _run(service.get_event, db, event_id)
    return _run(service.checkout, db, event, data, provider)


@router.get("/orders/{order_id}", response_model=schemas.OrderOut)
def get_order(order_id: int, hold_token: str, db: Session = Depends(get_db)):
    order = db.get(models.Order, order_id)
    if order is None or order.hold_token != hold_token:
        raise HTTPException(status_code=404, detail="Order not found")
    return service.order_summary(order)


# --- Payments ------------------------------------------------------------------

@router.post("/payments/fake/{payment_ref}/complete", response_model=schemas.OrderOut)
def fake_payment_complete(payment_ref: str, paid: bool = True, db: Session = Depends(get_db)):
    """Development only: pretend the buyer finished (or abandoned) paying."""
    if os.getenv("VYN_PAYMENT_PROVIDER", "fake") != "fake":
        raise HTTPException(status_code=404, detail="Not found")
    order = _run(service.confirm_payment, db, payment_ref, paid)
    return service.order_summary(order)
