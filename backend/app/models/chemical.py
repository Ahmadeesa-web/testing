from sqlalchemy import Column, Integer, String, Float, Date, Text, Enum as SAEnum
from sqlalchemy.orm import relationship
from ..database import Base
import enum

class HazardCategory(str, enum.Enum):
    FLAMMABLE = "FLAMMABLE"
    CORROSIVE = "CORROSIVE"
    TOXIC = "TOXIC"
    OXIDIZING = "OXIDIZING"
    EXPLOSIVE = "EXPLOSIVE"
    NONE = "NONE"

class Chemical(Base):
    __tablename__ = "chemicals"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, index=True)
    batch_number = Column(String, nullable=True)
    quantity = Column(Float, default=0.0, nullable=False)
    unit = Column(String, default="kg", nullable=False)
    cost_price = Column(Float, nullable=False)
    selling_price = Column(Float, nullable=False)
    storage_location = Column(String, nullable=True)
    expiry_date = Column(Date, nullable=True)
    hazard_category = Column(SAEnum(HazardCategory), default=HazardCategory.NONE)
    low_stock_threshold = Column(Float, default=10.0)
    description = Column(Text, nullable=True)

    purchase_items = relationship("PurchaseItem", back_populates="chemical")
    sale_items = relationship("SaleItem", back_populates="chemical")
