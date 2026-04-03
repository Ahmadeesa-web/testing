from pydantic import BaseModel
from typing import Optional, List
from datetime import date
from ..models.finance import LedgerEntryType, ExpenseType, EquityTransactionType

class LedgerItemSummary(BaseModel):
    name: str
    quantity: float
    unit: Optional[str] = None
    unit_price: float = 0.0

class LedgerEntryOut(BaseModel):
    id: Optional[int] = None
    date: date
    description: str
    entry_type: LedgerEntryType
    amount: float
    balance_after: float
    reference_type: Optional[str]
    reference_id: Optional[int]
    items: List[LedgerItemSummary] = []

    class Config:
        from_attributes = True

class ExpenseCategoryCreate(BaseModel):
    name: str

class ExpenseCategoryOut(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True

class ExpenseCreate(BaseModel):
    name: str
    amount: float
    date: date
    expense_type: ExpenseType
    category_id: Optional[int] = None
    notes: Optional[str] = None

class ExpenseUpdate(BaseModel):
    name: Optional[str] = None
    amount: Optional[float] = None
    date: Optional[date] = None
    expense_type: Optional[ExpenseType] = None
    category_id: Optional[int] = None
    notes: Optional[str] = None

class ExpenseOut(BaseModel):
    id: int
    name: str
    amount: float
    date: date
    expense_type: ExpenseType
    category_id: Optional[int]
    category_name: Optional[str] = None
    notes: Optional[str]

    class Config:
        from_attributes = True

class ProfitLossReport(BaseModel):
    period_start: date
    period_end: date
    total_revenue: float
    total_cogs: float
    gross_profit: float
    total_operational_expenses: float
    net_profit: float
    total_asset_expenses: float

class DashboardStats(BaseModel):
    total_stock_value: float
    total_sales: float
    total_purchases: float
    total_operational_expenses: float
    net_profit: float
    low_stock_count: int
    expiry_alerts_count: int
    unpaid_sales: float
    unpaid_purchases: float

class PaymentCreate(BaseModel):
    entity_id: int
    amount: float
    date: date
    notes: Optional[str] = None


# ─── New For Financial Statements ─────────────────────────────────────────────

class BalanceSheetOut(BaseModel):
    date: date
    # Assets
    cash_balance: float
    inventory_value: float
    accounts_receivable: float
    other_assets: float
    total_assets: float
    # Liabilities
    accounts_payable: float
    other_liabilities: float
    total_liabilities: float
    # Equity
    owner_equity: float

class OwnersEquityOut(BaseModel):
    period_start: date
    period_end: date
    beginning_equity: float
    net_income: float
    investments: float
    withdrawals: float
    ending_equity: float

class EquityTransactionCreate(BaseModel):
    date: date
    amount: float
    transaction_type: EquityTransactionType
    description: Optional[str] = None

class EquityTransactionOut(BaseModel):
    id: int
    date: date
    amount: float
    transaction_type: EquityTransactionType
    description: Optional[str]

    class Config:
        from_attributes = True
