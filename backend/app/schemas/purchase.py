from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from ..models.purchase import PaymentStatus

class PurchaseItemCreate(BaseModel):
    chemical_id: int
    quantity: float
    unit_price: float

class PurchaseItemOut(BaseModel):
    id: int
    chemical_id: int
    chemical_name: Optional[str] = None
    quantity: float
    unit_price: float
    total_price: float

    class Config:
        from_attributes = True

class PurchaseCreate(BaseModel):
    supplier_id: int
    date: date
    invoice_number: Optional[str] = None
    paid_amount: float = 0.0
    notes: Optional[str] = None
    items: List[PurchaseItemCreate]

class PurchaseUpdate(BaseModel):
    payment_status: Optional[PaymentStatus] = None
    paid_amount: Optional[float] = None
    notes: Optional[str] = None

class PurchaseOut(BaseModel):
    id: int
    supplier_id: int
    supplier_name: Optional[str] = None
    date: date
    invoice_number: Optional[str]
    total_amount: float
    paid_amount: float
    payment_status: PaymentStatus
    notes: Optional[str]
    items: List[PurchaseItemOut] = []

    class Config:
        from_attributes = True
