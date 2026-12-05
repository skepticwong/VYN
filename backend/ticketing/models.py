from sqlalchemy import JSON, Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import relationship

from ..database import Base


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True)
    title = Column(String, nullable=False)
    venue_name = Column(String, nullable=False)
    starts_at = Column(DateTime, nullable=False)
    max_seats_per_order = Column(Integer, nullable=False, default=6)
    hold_minutes = Column(Integer, nullable=False, default=10)
    kind = Column(String, nullable=False, default="show")  # show | exclusive
    description = Column(Text, nullable=False, default="")
    lineup = Column(String, nullable=False, default="")
    cover_url = Column(String, nullable=True)
    # Teaser shown on the home page before the premiere, without details.
    teaser = Column(String, nullable=False, default="")
    access = Column(String, nullable=False, default="open")  # open | invite
    invite_code = Column(String, nullable=True)
    # No premiere time = draft. The event appears at premiere_at and leaves the
    # public site at takedown_at. Tickets stay valid either way.
    premiere_at = Column(DateTime, nullable=True)
    takedown_at = Column(DateTime, nullable=True)
    # Floor plan canvas, in plan units (the frontend scales it to fit).
    plan_width = Column(Integer, nullable=False, default=1000)
    plan_height = Column(Integer, nullable=False, default=700)
    # Fixed shapes drawn on the plan: stage, bar, walls, entrances, labels.
    shapes = Column(JSON, nullable=False, default=list)

    sections = relationship("Section", back_populates="event", cascade="all, delete-orphan")
    seats = relationship("Seat", back_populates="event", cascade="all, delete-orphan")


class Section(Base):
    __tablename__ = "sections"
    __table_args__ = (UniqueConstraint("event_id", "key"),)

    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, index=True)
    key = Column(String, nullable=False)
    name = Column(String, nullable=False)
    color = Column(String, nullable=False)
    price = Column(Integer, nullable=False)  # MWK

    event = relationship("Event", back_populates="sections")


class Seat(Base):
    __tablename__ = "seats"
    __table_args__ = (UniqueConstraint("event_id", "row", "number"),)

    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False, index=True)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=False)
    row = Column(String, nullable=False)
    number = Column(Integer, nullable=False)
    x = Column(Integer, nullable=False)
    y = Column(Integer, nullable=False)
    price_override = Column(Integer, nullable=True)
    blocked = Column(Boolean, nullable=False, default=False)

    event = relationship("Event", back_populates="seats")
    section = relationship("Section")

    @property
    def price(self) -> int:
        return self.price_override if self.price_override is not None else self.section.price


class SeatHold(Base):
    """A seat reserved for one buyer while they check out.

    seat_id is unique, so the database itself refuses a second hold on a seat,
    even when two buyers click at the same instant.
    """

    __tablename__ = "seat_holds"

    id = Column(Integer, primary_key=True)
    seat_id = Column(Integer, ForeignKey("seats.id"), nullable=False, unique=True)
    hold_token = Column(String, nullable=False, index=True)
    expires_at = Column(DateTime, nullable=False)


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    hold_token = Column(String, nullable=False, index=True)
    buyer_name = Column(String, nullable=False)
    buyer_phone = Column(String, nullable=False)
    buyer_email = Column(String, nullable=True)
    amount = Column(Integer, nullable=False)  # MWK
    # pending_payment -> paid | failed | needs_refund
    status = Column(String, nullable=False, default="pending_payment")
    payment_ref = Column(String, nullable=True, unique=True)
    created_at = Column(DateTime, nullable=False)

    seats = relationship("OrderSeat", cascade="all, delete-orphan")
    tickets = relationship("Ticket", back_populates="order")


class OrderSeat(Base):
    __tablename__ = "order_seats"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False, index=True)
    seat_id = Column(Integer, ForeignKey("seats.id"), nullable=False)
    price = Column(Integer, nullable=False)

    seat = relationship("Seat")


class Ticket(Base):
    """An issued ticket. seat_id is unique: a seat can never be sold twice."""

    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)
    seat_id = Column(Integer, ForeignKey("seats.id"), nullable=False, unique=True)
    code = Column(String, nullable=False, unique=True)
    checked_in_at = Column(DateTime, nullable=True)

    order = relationship("Order", back_populates="tickets")
    seat = relationship("Seat")
