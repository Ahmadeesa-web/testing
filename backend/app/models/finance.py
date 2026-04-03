from sqlalchemy import Column, Integer, String, Float, Date, Text, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
from ..database import Base
import enum

class LedgerEntryType(str, enum.Enum):
    DEBIT = "DEBIT"
    CREDIT = "CREDIT"

class LedgerEntry(Base):
    __tablename__ = "ledger_entries"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(Date, nullable=False)
    description = Column(Text, nullable=False)
    entry_type = Column(SAEnum(LedgerEntryType), nullable=False)
    amount = Column(Float, nullable=False)
    balance_after = Column(Float, default=0.0)

    # Entity references (only one will be set per entry)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True)

    # Reference to source transaction
    reference_type = Column(String, nullable=True)   # "PURCHASE", "SALE", "PAYMENT", "EXPENSE"
    reference_id = Column(Integer, nullable=True)

    supplier = relationship("Supplier", back_populates="ledger_entries")
    customer = relationship("Customer", back_populates="ledger_entries")


class ExpenseCategory(Base):
    __tablename__ = "expense_categories"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    expenses = relationship("Expense", back_populates="category")


class ExpenseType(str, enum.Enum):
    OPERATIONAL = "OPERATIONAL"
    ASSET = "ASSET"


class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    amount = Column(Float, nullable=False)
    date = Column(Date, nullable=False)
    expense_type = Column(SAEnum(ExpenseType), nullable=False)
    category_id = Column(Integer, ForeignKey("expense_categories.id"), nullable=True)
    notes = Column(Text, nullable=True)

    category = relationship("ExpenseCategory", back_populates="expenses")


class EquityTransactionType(str, enum.Enum):
    INVESTMENT = "INVESTMENT"
    WITHDRAWAL = "WITHDRAWAL"

class EquityTransaction(Base):
    __tablename__ = "equity_transactions"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(Date, nullable=False)
    amount = Column(Float, nullable=False)
    transaction_type = Column(SAEnum(EquityTransactionType), nullable=False)
    description = Column(Text, nullable=True)
