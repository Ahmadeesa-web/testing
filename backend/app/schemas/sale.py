from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from ..models.sale import PaymentStatus

class SaleItemCreate(BaseModel):
    chemical_id: int
    quantity: float
    unit_price: float
    discount: float = 0.0

class SaleItemOut(BaseModel):
    id: int
    chemical_id: int
    chemical_name: Optional[str] = None
    quantity: float
    unit_price: float
    cost_price_snapshot: float
    discount: float
    total_price: float

    class Config:
        from_attributes = True

class SaleCreate(BaseModel):
    customer_id: int
    date: date
    discount_amount: float = 0.0
    paid_amount: float = 0.0
    notes: Optional[str] = None
    items: List[SaleItemCreate]

class SaleUpdate(BaseModel):
    payment_status: Optional[PaymentStatus] = None
    paid_amount: Optional[float] = None
    notes: Optional[str] = None

class SaleOut(BaseModel):
    id: int
    customer_id: int
    customer_name: Optional[str] = None
    date: date
    invoice_number: Optional[str]
    total_amount: float
    discount_amount: float
    paid_amount: float
    payment_status: PaymentStatus
    notes: Optional[str]
    items: List[SaleItemOut] = []

    class Config:
        from_attributes = True
