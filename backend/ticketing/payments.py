"""Payment providers behind one small interface.

The site only talks to `PaymentProvider`. Until a real provider (for example
PayChangu, which covers Airtel Money, TNM Mpamba and cards) is plugged in,
`FakeProvider` lets the whole checkout flow run locally and in tests.
"""
import os
import uuid
from dataclasses import dataclass
from typing import Protocol


@dataclass
class PaymentRequest:
    ref: str
    url: str


class PaymentProvider(Protocol):
    name: str

    def create_payment(self, order_id: int, amount: int, buyer_phone: str, buyer_email: str | None) -> PaymentRequest:
        """Start a payment and return where to send the buyer."""
        ...


class FakeProvider:
    """Approves nothing on its own: call POST /payments/fake/{ref}/complete to simulate the buyer paying."""

    name = "fake"

    def create_payment(self, order_id, amount, buyer_phone, buyer_email):
        ref = f"fake_{uuid.uuid4().hex}"
        return PaymentRequest(ref=ref, url=f"/payments/fake/{ref}")


def get_provider() -> PaymentProvider:
    name = os.getenv("VYN_PAYMENT_PROVIDER", "fake")
    if name == "fake":
        return FakeProvider()
    raise RuntimeError(f"Unknown payment provider: {name}")
