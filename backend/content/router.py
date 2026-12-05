import secrets
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from .. import clock
from ..auth import require_admin
from ..database import get_db
from ..payments import PaymentProvider, get_provider
from . import models, schemas

router = APIRouter(tags=["content"])
admin = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


def _released(q):
    """Products that buyers may see: active, and not part of a drop that hasn't been released yet."""
    return (q.outerjoin(models.Drop, models.Product.drop_id == models.Drop.id)
            .where(models.Product.active.is_(True),
                   or_(models.Product.drop_id.is_(None), models.Drop.release_at <= clock.now())))


# --- Public ----------------------------------------------------------------------

@router.get("/collaborators", response_model=List[schemas.CollaboratorOut])
def collaborators(db: Session = Depends(get_db)):
    return db.scalars(select(models.Collaborator).order_by(models.Collaborator.name)).all()


@router.get("/collaborators/{cid}", response_model=schemas.CollaboratorOut)
def collaborator(cid: int, db: Session = Depends(get_db)):
    c = db.get(models.Collaborator, cid)
    if not c:
        raise HTTPException(404, "Collaborator not found")
    return c


@router.get("/drops", response_model=List[schemas.DropOut])
def drops(db: Session = Depends(get_db)):
    """Released drops, newest first, plus the next unreleased one so the site can count down to it."""
    t = clock.now()
    released = db.scalars(select(models.Drop).where(models.Drop.release_at <= t)
                          .order_by(models.Drop.release_at.desc())).all()
    upcoming = db.scalars(select(models.Drop).where(models.Drop.release_at > t)
                          .order_by(models.Drop.release_at).limit(1)).all()
    return upcoming + released


@router.get("/products", response_model=List[schemas.ProductOut])
def products(category: Optional[str] = None, drop_id: Optional[int] = None, collaborator_id: Optional[int] = None,
             db: Session = Depends(get_db)):
    q = _released(select(models.Product))
    if category:
        q = q.where(models.Product.category == category)
    if drop_id:
        q = q.where(models.Product.drop_id == drop_id)
    if collaborator_id:
        q = q.where(models.Product.collaborator_id == collaborator_id)
    return db.scalars(q.order_by(models.Product.id.desc())).all()


@router.get("/products/{pid}", response_model=schemas.ProductOut)
def product(pid: int, db: Session = Depends(get_db)):
    p = db.scalars(_released(select(models.Product)).where(models.Product.id == pid)).first()
    if not p:
        raise HTTPException(404, "Product not found")
    return p


def _published(q):
    return q.where(models.Post.publish_at.is_not(None), models.Post.publish_at <= clock.now())


@router.get("/posts", response_model=List[schemas.PostOut])
def posts(kind: Optional[str] = None, db: Session = Depends(get_db)):
    q = _published(select(models.Post))
    if kind:
        q = q.where(models.Post.kind == kind)
    return db.scalars(q.order_by(models.Post.publish_at.desc())).all()


@router.get("/posts/{post_id}", response_model=schemas.PostOut)
def post(post_id: int, db: Session = Depends(get_db)):
    p = db.scalars(_published(select(models.Post)).where(models.Post.id == post_id)).first()
    if not p:
        raise HTTPException(404, "Post not found")
    return p


# --- Shop checkout ----------------------------------------------------------------

def order_out(order: models.ShopOrder):
    return {**{k: getattr(order, k) for k in ("id", "status", "amount", "buyer_name", "buyer_phone", "delivery",
                                               "address", "created_at")},
            "items": [{"product_id": i.product_id, "title": i.product.title, "size": i.size,
                       "quantity": i.quantity, "price": i.price} for i in order.items]}


@router.post("/shop/checkout", response_model=schemas.ShopCheckoutOut)
def shop_checkout(data: schemas.ShopCheckoutIn, db: Session = Depends(get_db),
                  provider: PaymentProvider = Depends(get_provider)):
    if data.delivery == "delivery" and not (data.address or "").strip():
        raise HTTPException(422, "A delivery address is needed")
    items = []
    for item in data.items:
        p = db.scalars(_released(select(models.Product)).where(models.Product.id == item.product_id)).first()
        if not p:
            raise HTTPException(404, f"Product {item.product_id} is not available")
        if p.sizes and item.size not in p.sizes:
            raise HTTPException(422, f"Pick a size for {p.title}")
        if p.stock < item.quantity:
            raise HTTPException(409, f"Only {p.stock} left of {p.title}")
        items.append(models.ShopOrderItem(product_id=p.id, size=item.size if p.sizes else None,
                                          quantity=item.quantity, price=p.price))
    order = models.ShopOrder(access_key=secrets.token_urlsafe(16), buyer_name=data.buyer_name,
                             buyer_phone=data.buyer_phone, buyer_email=data.buyer_email, delivery=data.delivery,
                             address=data.address, amount=sum(i.price * i.quantity for i in items),
                             status="pending_payment", created_at=clock.now(), items=items)
    db.add(order)
    db.flush()
    payment = provider.create_payment(order.id, order.amount, data.buyer_phone, data.buyer_email)
    order.payment_ref = payment.ref
    db.commit()
    return {"order_id": order.id, "access_key": order.access_key, "amount": order.amount,
            "payment_ref": payment.ref, "payment_url": payment.url}


@router.get("/shop/orders/{order_id}", response_model=schemas.ShopOrderOut)
def shop_order(order_id: int, key: str, db: Session = Depends(get_db)):
    order = db.get(models.ShopOrder, order_id)
    if not order or not secrets.compare_digest(order.access_key, key):
        raise HTTPException(404, "Order not found")
    return order_out(order)


def confirm_shop_payment(db: Session, order: models.ShopOrder, paid: bool) -> models.ShopOrder:
    """Take stock only once money arrives. Safe to call more than once."""
    if order.status != "pending_payment":
        return order
    if not paid:
        order.status = "failed"
    else:
        try:
            with db.begin_nested():
                for item in order.items:
                    res = db.execute(update(models.Product)
                                     .where(models.Product.id == item.product_id, models.Product.stock >= item.quantity)
                                     .values(stock=models.Product.stock - item.quantity))
                    if res.rowcount != 1:
                        raise ValueError("sold out")
            order.status = "paid"
        except ValueError:
            order.status = "needs_refund"
    db.commit()
    db.refresh(order)
    return order


# --- Admin ------------------------------------------------------------------------

def crud(path: str, model, schema_in, schema_out, order_by):
    @admin.get(f"/{path}", response_model=List[schema_out], name=f"admin_list_{path}")
    def list_(db: Session = Depends(get_db)):
        return db.scalars(select(model).order_by(order_by)).all()

    @admin.post(f"/{path}", response_model=schema_out, name=f"admin_create_{path}")
    def create(data: schema_in, db: Session = Depends(get_db)):
        obj = model(**data.model_dump())
        db.add(obj)
        db.commit()
        db.refresh(obj)
        return obj

    @admin.put(f"/{path}/{{obj_id}}", response_model=schema_out, name=f"admin_update_{path}")
    def update_(obj_id: int, data: schema_in, db: Session = Depends(get_db)):
        obj = db.get(model, obj_id)
        if not obj:
            raise HTTPException(404, "Not found")
        for k, v in data.model_dump().items():
            setattr(obj, k, v)
        db.commit()
        db.refresh(obj)
        return obj

    @admin.delete(f"/{path}/{{obj_id}}", status_code=204, name=f"admin_delete_{path}")
    def delete_(obj_id: int, db: Session = Depends(get_db)):
        obj = db.get(model, obj_id)
        if obj:
            db.delete(obj)
            db.commit()


crud("collaborators", models.Collaborator, schemas.CollaboratorIn, schemas.CollaboratorOut, models.Collaborator.name)
crud("drops", models.Drop, schemas.DropIn, schemas.DropOut, models.Drop.release_at.desc())
crud("products", models.Product, schemas.ProductIn, schemas.ProductOut, models.Product.id.desc())
crud("posts", models.Post, schemas.PostIn, schemas.PostOut, models.Post.id.desc())


@admin.get("/shop-orders", response_model=List[schemas.ShopOrderOut])
def admin_shop_orders(db: Session = Depends(get_db)):
    orders = db.scalars(select(models.ShopOrder).where(models.ShopOrder.status != "pending_payment")
                        .order_by(models.ShopOrder.created_at.desc())).all()
    return [order_out(o) for o in orders]


@admin.put("/shop-orders/{order_id}", response_model=schemas.ShopOrderOut)
def admin_set_order_status(order_id: int, data: schemas.OrderStatusIn, db: Session = Depends(get_db)):
    order = db.get(models.ShopOrder, order_id)
    if not order:
        raise HTTPException(404, "Order not found")
    if data.status == "fulfilled" and order.status != "paid":
        raise HTTPException(409, "Only paid orders can be marked fulfilled")
    order.status = data.status
    db.commit()
    return order_out(order)
