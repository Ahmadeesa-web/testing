from pydantic import BaseModel
from typing import Optional
from datetime import date
from ..models.chemical import HazardCategory

class ChemicalCreate(BaseModel):
    name: str
    batch_number: Optional[str] = None
    quantity: float = 0.0
    unit: str = "kg"
    cost_price: float
    selling_price: float
    storage_location: Optional[str] = None
    expiry_date: Optional[date] = None
    hazard_category: HazardCategory = HazardCategory.NONE
    low_stock_threshold: float = 10.0
    description: Optional[str] = None

class ChemicalUpdate(BaseModel):
    name: Optional[str] = None
    batch_number: Optional[str] = None
    unit: Optional[str] = None
    cost_price: Optional[float] = None
    selling_price: Optional[float] = None
    storage_location: Optional[str] = None
    expiry_date: Optional[date] = None
    hazard_category: Optional[HazardCategory] = None
    low_stock_threshold: Optional[float] = None
    description: Optional[str] = None

class ChemicalOut(BaseModel):
    id: int
    name: str
    batch_number: Optional[str]
    quantity: float
    unit: str
    cost_price: float
    selling_price: float
    storage_location: Optional[str]
    expiry_date: Optional[date]
    hazard_category: HazardCategory
    low_stock_threshold: float
    description: Optional[str]

    class Config:
        from_attributes = True
