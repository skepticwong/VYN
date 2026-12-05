from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class EventCreate(BaseModel):
    title: str = Field(min_length=1)
    venue_name: str = Field(min_length=1)
    starts_at: datetime
    max_seats_per_order: int = Field(6, ge=1, le=50)
    hold_minutes: int = Field(10, ge=1, le=60)
    kind: Literal["show", "exclusive"] = "show"
    description: str = ""
    lineup: str = ""
    cover_url: Optional[str] = None
    teaser: str = ""
    access: Literal["open", "invite"] = "open"
    invite_code: Optional[str] = None
    premiere_at: Optional[datetime] = None
    takedown_at: Optional[datetime] = None


class PublicEventOut(BaseModel):
    id: int
    title: str
    venue_name: str
    starts_at: datetime
    max_seats_per_order: int
    hold_minutes: int
    kind: str
    description: str
    lineup: str
    cover_url: Optional[str] = None
    access: str
    premiere_at: Optional[datetime] = None


EventOut = PublicEventOut


class AdminEventOut(EventCreate):
    id: int
    status: str = "draft"
    capacity: int = 0
    sold: int = 0
    revenue: int = 0


class TeaserOut(BaseModel):
    premiere_at: datetime
    teaser: str


class Shape(BaseModel):
    kind: Literal["stage", "bar", "wall", "entrance", "label", "table"]
    x: int
    y: int
    w: int = 0
    h: int = 0
    label: str = ""


class SectionIn(BaseModel):
    key: str
    name: str
    color: str
    price: int = Field(ge=0)


class SeatIn(BaseModel):
    row: str
    number: int
    x: int
    y: int
    section: str
    price: Optional[int] = Field(None, ge=0)
    blocked: bool = False


class FloorPlanIn(BaseModel):
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    shapes: List[Shape] = []
    sections: List[SectionIn]
    seats: List[SeatIn]


SeatStatus = Literal["available", "held", "yours", "sold", "blocked"]


class SeatOut(BaseModel):
    id: int
    row: str
    number: int
    x: int
    y: int
    section: str
    price: int
    status: SeatStatus


class SeatMapOut(BaseModel):
    event: EventOut
    width: int
    height: int
    shapes: List[Shape]
    sections: List[SectionIn]
    seats: List[SeatOut]
    hold_expires_at: Optional[datetime] = None


class HoldIn(BaseModel):
    seat_ids: List[int] = Field(min_length=1)
    hold_token: Optional[str] = None


class HoldOut(BaseModel):
    hold_token: str
    seat_ids: List[int]
    expires_at: datetime


class CheckoutIn(BaseModel):
    hold_token: str
    buyer_name: str = Field(min_length=1)
    buyer_phone: str = Field(min_length=5)
    buyer_email: Optional[str] = None


class CheckoutOut(BaseModel):
    order_id: int
    amount: int
    payment_ref: str
    payment_url: str


class TicketOut(BaseModel):
    code: str
    row: str
    number: int
    section: str


class OrderOut(BaseModel):
    id: int
    status: str
    amount: int
    tickets: List[TicketOut]


class CheckInOut(BaseModel):
    code: str
    event_title: str
    row: str
    number: int
    section: str
    checked_in_at: datetime
