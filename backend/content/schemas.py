from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

ORM = ConfigDict(from_attributes=True)


class CollaboratorIn(BaseModel):
    name: str = Field(min_length=1)
    discipline: Literal["fashion", "art", "music", "writing", "other"]
    bio: str = ""
    image_url: Optional[str] = None
    instagram: Optional[str] = None


class CollaboratorOut(CollaboratorIn):
    model_config = ORM
    id: int


class DropIn(BaseModel):
    name: str = Field(min_length=1)
    story: str = ""
    cover_url: Optional[str] = None
    release_at: datetime
    collaborator_id: Optional[int] = None


class DropOut(DropIn):
    model_config = ORM
    id: int


class ProductIn(BaseModel):
    title: str = Field(min_length=1)
    category: Literal["fashion", "art", "music"]
    description: str = ""
    price: int = Field(ge=0)
    stock: int = Field(ge=0)
    edition_size: Optional[int] = Field(None, ge=1)
    sizes: List[str] = []
    details: str = ""
    image_url: Optional[str] = None
    preview_url: Optional[str] = None
    active: bool = True
    drop_id: Optional[int] = None
    collaborator_id: Optional[int] = None


class ProductOut(ProductIn):
    model_config = ORM
    id: int
    collaborator: Optional[CollaboratorOut] = None
    drop: Optional[DropOut] = None


class PostIn(BaseModel):
    kind: Literal["article", "poem", "story"]
    title: str = Field(min_length=1)
    author: str = Field(min_length=1)
    excerpt: str = ""
    body: str = ""
    cover_url: Optional[str] = None
    publish_at: Optional[datetime] = None


class PostOut(PostIn):
    model_config = ORM
    id: int


class CartItem(BaseModel):
    product_id: int
    size: Optional[str] = None
    quantity: int = Field(1, ge=1, le=20)


class ShopCheckoutIn(BaseModel):
    items: List[CartItem] = Field(min_length=1)
    buyer_name: str = Field(min_length=1)
    buyer_phone: str = Field(min_length=5)
    buyer_email: Optional[str] = None
    delivery: Literal["pickup", "delivery"] = "pickup"
    address: Optional[str] = None


class ShopCheckoutOut(BaseModel):
    order_id: int
    access_key: str
    amount: int
    payment_ref: str
    payment_url: str


class ShopOrderItemOut(BaseModel):
    product_id: int
    title: str
    size: Optional[str]
    quantity: int
    price: int


class ShopOrderOut(BaseModel):
    id: int
    status: str
    amount: int
    buyer_name: str
    buyer_phone: str
    delivery: str
    address: Optional[str]
    created_at: datetime
    items: List[ShopOrderItemOut]


class OrderStatusIn(BaseModel):
    status: Literal["fulfilled", "cancelled"]
