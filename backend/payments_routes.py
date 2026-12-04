import os

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from .content import models as content_models
from .content.router import confirm_shop_payment, order_out
from .database import get_db
from .ticketing import models as ticket_models
from .ticketing import service as ticketing

router = APIRouter(tags=["payments"])


@router.post("/payments/fake/{payment_ref}/complete")
def fake_payment_complete(payment_ref: str, paid: bool = True, db: Session = Depends(get_db)):
    """Development only: pretend the buyer finished (or abandoned) paying, for a ticket or shop order."""
    if os.getenv("VYN_PAYMENT_PROVIDER", "fake") != "fake":
        raise HTTPException(status_code=404, detail="Not found")
    if db.scalar(select(ticket_models.Order.id).where(ticket_models.Order.payment_ref == payment_ref)):
        return ticketing.order_summary(ticketing.confirm_payment(db, payment_ref, paid))
    order = db.scalar(select(content_models.ShopOrder).where(content_models.ShopOrder.payment_ref == payment_ref))
    if order is None:
        raise HTTPException(status_code=404, detail="Unknown payment")
    return order_out(confirm_shop_payment(db, order, paid))
