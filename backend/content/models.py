from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from ..database import Base


class Collaborator(Base):
    __tablename__ = "collaborators"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    discipline = Column(String, nullable=False)  # fashion | art | music | writing | other
    bio = Column(Text, nullable=False, default="")
    image_url = Column(String, nullable=True)
    instagram = Column(String, nullable=True)


class Drop(Base):
    """A release of pieces made with one or more collaborators."""

    __tablename__ = "drops"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    story = Column(Text, nullable=False, default="")
    cover_url = Column(String, nullable=True)
    release_at = Column(DateTime, nullable=False)
    collaborator_id = Column(Integer, ForeignKey("collaborators.id"), nullable=True)

    collaborator = relationship("Collaborator")
    products = relationship("Product", back_populates="drop")


class Product(Base):
    __tablename__ = "products"

    id = Column(Integer, primary_key=True)
    title = Column(String, nullable=False)
    category = Column(String, nullable=False)  # fashion | art | music
    description = Column(Text, nullable=False, default="")
    price = Column(Integer, nullable=False)  # MWK
    stock = Column(Integer, nullable=False, default=1)
    edition_size = Column(Integer, nullable=True)  # "only 10 made"
    sizes = Column(JSON, nullable=False, default=list)  # fashion only, e.g. ["S", "M", "L"]
    details = Column(String, nullable=False, default="")  # medium and dimensions, format, fabric
    image_url = Column(String, nullable=True)
    preview_url = Column(String, nullable=True)  # music: audio preview
    active = Column(Boolean, nullable=False, default=True)
    drop_id = Column(Integer, ForeignKey("drops.id"), nullable=True)
    collaborator_id = Column(Integer, ForeignKey("collaborators.id"), nullable=True)

    drop = relationship("Drop", back_populates="products")
    collaborator = relationship("Collaborator")


class Post(Base):
    __tablename__ = "posts"

    id = Column(Integer, primary_key=True)
    kind = Column(String, nullable=False)  # article | poem | story
    title = Column(String, nullable=False)
    author = Column(String, nullable=False)
    excerpt = Column(String, nullable=False, default="")
    body = Column(Text, nullable=False, default="")
    cover_url = Column(String, nullable=True)
    publish_at = Column(DateTime, nullable=True)  # none = draft


class ShopOrder(Base):
    __tablename__ = "shop_orders"

    id = Column(Integer, primary_key=True)
    access_key = Column(String, nullable=False)  # lets the buyer see their own order
    buyer_name = Column(String, nullable=False)
    buyer_phone = Column(String, nullable=False)
    buyer_email = Column(String, nullable=True)
    delivery = Column(String, nullable=False, default="pickup")  # pickup | delivery
    address = Column(String, nullable=True)
    amount = Column(Integer, nullable=False)
    # pending_payment -> paid -> fulfilled ; or failed | needs_refund
    status = Column(String, nullable=False, default="pending_payment")
    payment_ref = Column(String, nullable=True, unique=True)
    created_at = Column(DateTime, nullable=False)

    items = relationship("ShopOrderItem", cascade="all, delete-orphan")


class ShopOrderItem(Base):
    __tablename__ = "shop_order_items"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("shop_orders.id"), nullable=False, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    size = Column(String, nullable=True)
    quantity = Column(Integer, nullable=False)
    price = Column(Integer, nullable=False)

    product = relationship("Product")
