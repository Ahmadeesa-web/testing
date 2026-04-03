from sqlalchemy import Column, Integer, String, Float, Date, Text, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
from ..database import Base
import enum

class PaymentStatus(str, enum.Enum):
    PAID = "PAID"
    UNPAID = "UNPAID"
    PARTIAL = "PARTIAL"

class Sale(Base):
    __tablename__ = "sales"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    date = Column(Date, nullable=False)
    invoice_number = Column(String, unique=True, index=True)
    total_amount = Column(Float, default=0.0)
    discount_amount = Column(Float, default=0.0)
    paid_amount = Column(Float, default=0.0)
    payment_status = Column(SAEnum(PaymentStatus), default=PaymentStatus.UNPAID)
    notes = Column(Text, nullable=True)

    customer = relationship("Customer", back_populates="sales")
    items = relationship("SaleItem", back_populates="sale", cascade="all, delete-orphan")


class SaleItem(Base):
    __tablename__ = "sale_items"

    id = Column(Integer, primary_key=True, index=True)
    sale_id = Column(Integer, ForeignKey("sales.id"), nullable=False)
    chemical_id = Column(Integer, ForeignKey("chemicals.id"), nullable=False)
    quantity = Column(Float, nullable=False)
    unit_price = Column(Float, nullable=False)
    cost_price_snapshot = Column(Float, nullable=False)  # for COGS calculation
    discount = Column(Float, default=0.0)
    total_price = Column(Float, nullable=False)

    sale = relationship("Sale", back_populates="items")
    chemical = relationship("Chemical", back_populates="sale_items")
