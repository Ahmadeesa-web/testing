from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date
from ..database import get_db
from ..models import (
    LedgerEntry, Expense, ExpenseCategory, Chemical, Sale, SaleItem, Purchase,
    EquityTransaction, EquityTransactionType
)
from ..models.finance import ExpenseType
from ..schemas.finance import (
    LedgerEntryOut, ExpenseCategoryCreate, ExpenseCategoryOut,
    ExpenseCreate, ExpenseUpdate, ExpenseOut,
    ProfitLossReport, DashboardStats,
    BalanceSheetOut, OwnersEquityOut, EquityTransactionCreate, EquityTransactionOut
)
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/finance", tags=["Finance"])

from sqlalchemy import func
from ..models.finance import LedgerEntryType
from ..models.purchase import Purchase, PurchaseItem, PaymentStatus as PurchasePaymentStatus
from ..models.chemical import Chemical
from ..models.sale import Sale, SaleItem, PaymentStatus as SalePaymentStatus

def _enrich_entries(entries: list, db: Session) -> list:
    """Attach items (name + qty) to each ledger entry by bulk-fetching related Sale/Purchase items."""
    sale_ids = [e.reference_id for e in entries if e.reference_type == "SALE" and e.reference_id]
    purchase_ids = [e.reference_id for e in entries if e.reference_type == "PURCHASE" and e.reference_id]

    # Bulk fetch Sale items
    sale_items_map = {}
    if sale_ids:
        rows = db.query(SaleItem, Chemical).join(Chemical, SaleItem.chemical_id == Chemical.id).filter(SaleItem.sale_id.in_(sale_ids)).all()
        for si, chem in rows:
            if si.sale_id not in sale_items_map: sale_items_map[si.sale_id] = []
            sale_items_map[si.sale_id].append({"name": chem.name, "quantity": si.quantity, "unit": chem.unit, "unit_price": si.unit_price})

    # Bulk fetch Purchase items
    purchase_items_map = {}
    if purchase_ids:
        rows = db.query(PurchaseItem, Chemical).join(Chemical, PurchaseItem.chemical_id == Chemical.id).filter(PurchaseItem.purchase_id.in_(purchase_ids)).all()
        for pi, chem in rows:
            if pi.purchase_id not in purchase_items_map: purchase_items_map[pi.purchase_id] = []
            purchase_items_map[pi.purchase_id].append({"name": chem.name, "quantity": pi.quantity, "unit": chem.unit, "unit_price": pi.unit_price})

    result = []
    for e in entries:
        items = []
        if e.reference_type == "SALE":
            items = sale_items_map.get(e.reference_id, [])
        elif e.reference_type == "PURCHASE":
            items = purchase_items_map.get(e.reference_id, [])
            
        result.append({
            "id": e.id,
            "date": e.date,
            "description": e.description,
            "entry_type": e.entry_type,
            "amount": e.amount,
            "balance_after": e.balance_after,
            "reference_type": e.reference_type,
            "reference_id": e.reference_id,
            "items": items,
        })
    return result

@router.get("/ledger/supplier/{supplier_id}", response_model=List[LedgerEntryOut])
def supplier_ledger(
    supplier_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    # Base balance before from_date
    initial_balance = 0.0
    if from_date:
        historical = db.query(LedgerEntry).filter(LedgerEntry.supplier_id == supplier_id, LedgerEntry.date < from_date).all()
        for h in historical:
             if h.entry_type == LedgerEntryType.CREDIT:
                 initial_balance += h.amount
             else:
                 initial_balance -= h.amount

    q = db.query(LedgerEntry).filter(LedgerEntry.supplier_id == supplier_id)
    if from_date: q = q.filter(LedgerEntry.date >= from_date)
    if to_date: q = q.filter(LedgerEntry.date <= to_date)
    
    entries = q.order_by(LedgerEntry.date.asc(), LedgerEntry.id.asc()).all()
    running_balance = initial_balance
    result = []
    
    if from_date:
        result.append({
            "id": None,
            "date": from_date,
            "description": "Opening Balance",
            "entry_type": LedgerEntryType.CREDIT if initial_balance >= 0 else LedgerEntryType.DEBIT,
            "amount": abs(initial_balance),
            "balance_after": initial_balance,
            "reference_type": "SYSTEM",
            "reference_id": None,
            "items": [],
        })

    for e in entries:
        if e.entry_type == LedgerEntryType.CREDIT: running_balance += e.amount
        else: running_balance -= e.amount
        e.balance_after = running_balance
    
    result.extend(_enrich_entries(entries, db))
    return result

@router.get("/ledger/customer/{customer_id}", response_model=List[LedgerEntryOut])
def customer_ledger(
    customer_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    initial_balance = 0.0
    if from_date:
        historical = db.query(LedgerEntry).filter(LedgerEntry.customer_id == customer_id, LedgerEntry.date < from_date).all()
        for h in historical:
             if h.entry_type == LedgerEntryType.DEBIT:
                 initial_balance += h.amount
             else:
                 initial_balance -= h.amount

    q = db.query(LedgerEntry).filter(LedgerEntry.customer_id == customer_id)
    if from_date: q = q.filter(LedgerEntry.date >= from_date)
    if to_date: q = q.filter(LedgerEntry.date <= to_date)
    
    entries = q.order_by(LedgerEntry.date.asc(), LedgerEntry.id.asc()).all()
    running_balance = initial_balance
    result = []

    if from_date:
        result.append({
            "id": None,
            "date": from_date,
            "description": "Opening Balance",
            "entry_type": LedgerEntryType.DEBIT if initial_balance >= 0 else LedgerEntryType.CREDIT,
            "amount": abs(initial_balance),
            "balance_after": initial_balance,
            "reference_type": "SYSTEM",
            "reference_id": None,
            "items": [],
        })

    for e in entries:
        if e.entry_type == LedgerEntryType.DEBIT: running_balance += e.amount
        else: running_balance -= e.amount
        e.balance_after = running_balance
    
    result.extend(_enrich_entries(entries, db))
    return result

# ─── Expense Categories ───────────────────────────────────────────────────────

@router.get("/expense-categories", response_model=List[ExpenseCategoryOut])
def list_expense_categories(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(ExpenseCategory).all()

@router.post("/expense-categories", response_model=ExpenseCategoryOut, status_code=201)
def create_expense_category(payload: ExpenseCategoryCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    cat = ExpenseCategory(name=payload.name)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat

@router.delete("/expense-categories/{cat_id}")
def delete_expense_category(cat_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    cat = db.query(ExpenseCategory).filter(ExpenseCategory.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")
    db.delete(cat)
    db.commit()
    return {"message": "Category deleted"}

# ─── Expenses ─────────────────────────────────────────────────────────────────

@router.get("/expenses", response_model=List[ExpenseOut])
def list_expenses(
    expense_type: Optional[ExpenseType] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    q = db.query(Expense)
    if expense_type: q = q.filter(Expense.expense_type == expense_type)
    if from_date: q = q.filter(Expense.date >= from_date)
    if to_date: q = q.filter(Expense.date <= to_date)
    expenses = q.order_by(Expense.date.desc()).all()
    result = []
    for e in expenses:
        result.append({
            **e.__dict__,
            "category_name": e.category.name if e.category else None
        })
    return result

@router.post("/expenses", response_model=ExpenseOut, status_code=201)
def create_expense(payload: ExpenseCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    exp = Expense(**payload.model_dump())
    db.add(exp)
    db.commit()
    db.refresh(exp)
    return {**exp.__dict__, "category_name": exp.category.name if exp.category else None}

@router.put("/expenses/{expense_id}", response_model=ExpenseOut)
def update_expense(expense_id: int, payload: ExpenseUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    exp = db.query(Expense).filter(Expense.id == expense_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(exp, k, v)
    db.commit()
    db.refresh(exp)
    return {**exp.__dict__, "category_name": exp.category.name if exp.category else None}

@router.delete("/expenses/{expense_id}")
def delete_expense(expense_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    exp = db.query(Expense).filter(Expense.id == expense_id).first()
    if not exp:
        raise HTTPException(status_code=404, detail="Expense not found")
    db.delete(exp)
    db.commit()
    return {"message": "Expense deleted"}

# ─── P&L Report ───────────────────────────────────────────────────────────────

@router.get("/profit-loss", response_model=ProfitLossReport)
def profit_loss_report(
    from_date: date = Query(...),
    to_date: date = Query(...),
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    # Revenue = sum of all sale totals in period
    sales = db.query(Sale).filter(Sale.date >= from_date, Sale.date <= to_date).all()
    total_revenue = sum(s.total_amount for s in sales)

    # COGS = sum of (cost_price_snapshot × quantity) for all sold items
    total_cogs = 0.0
    for sale in sales:
        for item in sale.items:
            total_cogs += item.cost_price_snapshot * item.quantity

    gross_profit = total_revenue - total_cogs

    # Operational expenses only
    op_expenses = db.query(Expense).filter(
        Expense.date >= from_date,
        Expense.date <= to_date,
        Expense.expense_type == ExpenseType.OPERATIONAL
    ).all()
    total_op_expenses = sum(e.amount for e in op_expenses)

    # Asset expenses (tracked separately, NOT in P&L)
    asset_expenses = db.query(Expense).filter(
        Expense.date >= from_date,
        Expense.date <= to_date,
        Expense.expense_type == ExpenseType.ASSET
    ).all()
    total_asset_expenses = sum(e.amount for e in asset_expenses)

    net_profit = gross_profit - total_op_expenses

    return {
        "period_start": from_date,
        "period_end": to_date,
        "total_revenue": total_revenue,
        "total_cogs": total_cogs,
        "gross_profit": gross_profit,
        "total_operational_expenses": total_op_expenses,
        "net_profit": net_profit,
        "total_asset_expenses": total_asset_expenses,
    }

# ─── Dashboard Stats ──────────────────────────────────────────────────────────

@router.get("/dashboard", response_model=DashboardStats)
def dashboard_stats(db: Session = Depends(get_db), _=Depends(get_current_user)):
    from datetime import timedelta
    
    # 1. Chemical stats (Stock value, low stock, expiry)
    chemicals = db.query(Chemical).all()
    total_stock_value = sum(c.quantity * c.cost_price for c in chemicals)
    low_stock_count = sum(1 for c in chemicals if c.quantity <= c.low_stock_threshold)
    
    cutoff = date.today() + timedelta(days=30)
    expiry_alerts = sum(1 for c in chemicals if c.expiry_date and c.expiry_date <= cutoff)

    # 2. Aggregated Financials
    total_sales = db.query(func.coalesce(func.sum(Sale.total_amount), 0.0)).scalar()
    total_purchases = db.query(func.coalesce(func.sum(Purchase.total_amount), 0.0)).scalar()
    
    total_op_expenses = db.query(func.coalesce(func.sum(Expense.amount), 0.0)).filter(
        Expense.expense_type == ExpenseType.OPERATIONAL
    ).scalar()

    cogs = db.query(func.coalesce(func.sum(SaleItem.cost_price_snapshot * SaleItem.quantity), 0.0)).scalar()
    
    unpaid_sales = db.query(func.coalesce(func.sum(Sale.total_amount - Sale.paid_amount), 0.0)).filter(
        Sale.payment_status != SalePaymentStatus.PAID
    ).scalar()

    unpaid_purchases = db.query(func.coalesce(func.sum(Purchase.total_amount - Purchase.paid_amount), 0.0)).filter(
        Purchase.payment_status != PurchasePaymentStatus.PAID
    ).scalar()

    net_profit = float(total_sales) - float(cogs) - float(total_op_expenses)

    return {
        "total_stock_value": float(total_stock_value),
        "total_sales": float(total_sales),
        "total_purchases": float(total_purchases),
        "total_operational_expenses": float(total_op_expenses),
        "net_profit": float(net_profit),
        "low_stock_count": int(low_stock_count),
        "expiry_alerts_count": int(expiry_alerts),
        "unpaid_sales": float(unpaid_sales),
        "unpaid_purchases": float(unpaid_purchases),
    }

# ─── Chart Data ───────────────────────────────────────────────────────────────

@router.get("/charts/monthly")
def monthly_chart_data(year: int = Query(default=2026), db: Session = Depends(get_db), _=Depends(get_current_user)):
    from sqlalchemy import extract, func
    results = []
    for month in range(1, 13):
        sales = db.query(func.coalesce(func.sum(Sale.total_amount), 0)).filter(
            extract('year', Sale.date) == year, extract('month', Sale.date) == month
        ).scalar()
        purchases = db.query(func.coalesce(func.sum(Purchase.total_amount), 0)).filter(
            extract('year', Purchase.date) == year, extract('month', Purchase.date) == month
        ).scalar()
        expenses = db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(
            extract('year', Expense.date) == year,
            extract('month', Expense.date) == month,
            Expense.expense_type == ExpenseType.OPERATIONAL
        ).scalar()
        results.append({
            "month": month,
            "sales": float(sales),
            "purchases": float(purchases),
            "expenses": float(expenses),
        })
    return results


# ─── Balance Sheet ────────────────────────────────────────────────────────────

@router.get("/balance-sheet", response_model=BalanceSheetOut)
def get_balance_sheet(as_of: date = Query(default=None), db: Session = Depends(get_db), _=Depends(get_current_user)):
    if not as_of: as_of = date.today()

    # Assets
    # 1. Cash (Calculated)
    total_sales_paid = db.query(func.coalesce(func.sum(Sale.paid_amount), 0.0)).filter(Sale.date <= as_of).scalar()
    total_purchases_paid = db.query(func.coalesce(func.sum(Purchase.paid_amount), 0.0)).filter(Purchase.date <= as_of).scalar()
    total_expenses = db.query(func.coalesce(func.sum(Expense.amount), 0.0)).filter(Expense.date <= as_of).scalar()
    total_investments = db.query(func.coalesce(func.sum(EquityTransaction.amount), 0.0)).filter(
        EquityTransaction.date <= as_of, EquityTransaction.transaction_type == EquityTransactionType.INVESTMENT
    ).scalar()
    total_withdrawals = db.query(func.coalesce(func.sum(EquityTransaction.amount), 0.0)).filter(
        EquityTransaction.date <= as_of, EquityTransaction.transaction_type == EquityTransactionType.WITHDRAWAL
    ).scalar()

    cash_balance = float(total_sales_paid) - float(total_purchases_paid) - float(total_expenses) + float(total_investments) - float(total_withdrawals)

    # 2. Inventory Value
    inventory_val = db.query(func.coalesce(func.sum(Chemical.quantity * Chemical.cost_price), 0.0)).scalar()

    # 3. A/R (Receivables)
    accounts_receivable = db.query(func.coalesce(func.sum(Sale.total_amount - Sale.paid_amount), 0.0)).filter(Sale.date <= as_of).scalar()

    # 4. Long-term Assets (Asset Expenses)
    other_assets = db.query(func.coalesce(func.sum(Expense.amount), 0.0)).filter(
        Expense.date <= as_of, Expense.expense_type == ExpenseType.ASSET
    ).scalar()

    total_assets = float(cash_balance) + float(inventory_val) + float(accounts_receivable) + float(other_assets)

    # Liabilities
    # 1. A/P (Payables)
    accounts_payable = db.query(func.coalesce(func.sum(Purchase.total_amount - Purchase.paid_amount), 0.0)).filter(Purchase.date <= as_of).scalar()
    total_liabilities = float(accounts_payable)

    # Equity
    owner_equity = total_assets - total_liabilities

    return {
        "date": as_of,
        "cash_balance": cash_balance,
        "inventory_value": inventory_val,
        "accounts_receivable": float(accounts_receivable),
        "other_assets": float(other_assets),
        "total_assets": total_assets,
        "accounts_payable": float(accounts_payable),
        "other_liabilities": 0.0,
        "total_liabilities": total_liabilities,
        "owner_equity": owner_equity,
    }


# ─── Owner's Equity ──────────────────────────────────────────────────────────

@router.get("/owners-equity", response_model=OwnersEquityOut)
def get_owners_equity(
    from_date: date = Query(...),
    to_date: date = Query(...),
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    # Beginning Equity (Total Assets - Total Liabilities as of from_date - 1 day)
    from datetime import timedelta
    prev_date = from_date - timedelta(days=1)
    bs_prev = get_balance_sheet(as_of=prev_date, db=db, _=_)
    beginning_equity = bs_prev["owner_equity"]

    # Net Income for period
    pl = profit_loss_report(from_date=from_date, to_date=to_date, db=db, _=_)
    net_income = pl["net_profit"]

    # Investments and Withdrawals in period
    invests = db.query(func.coalesce(func.sum(EquityTransaction.amount), 0)).filter(
        EquityTransaction.date >= from_date, EquityTransaction.date <= to_date,
        EquityTransaction.transaction_type == EquityTransactionType.INVESTMENT
    ).scalar()
    withdraws = db.query(func.coalesce(func.sum(EquityTransaction.amount), 0)).filter(
        EquityTransaction.date >= from_date, EquityTransaction.date <= to_date,
        EquityTransaction.transaction_type == EquityTransactionType.WITHDRAWAL
    ).scalar()

    ending_equity = beginning_equity + net_income + float(invests) - float(withdraws)

    return {
        "period_start": from_date,
        "period_end": to_date,
        "beginning_equity": beginning_equity,
        "net_income": net_income,
        "investments": float(invests),
        "withdrawals": float(withdraws),
        "ending_equity": ending_equity,
    }


# ─── Equity Transactions CRUD ────────────────────────────────────────────────

@router.get("/equity-transactions", response_model=List[EquityTransactionOut])
def list_equity_transactions(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(EquityTransaction).order_by(EquityTransaction.date.desc()).all()

@router.post("/equity-transactions", response_model=EquityTransactionOut, status_code=201)
def create_equity_transaction(payload: EquityTransactionCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    tx = EquityTransaction(**payload.model_dump())
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx

@router.delete("/equity-transactions/{tx_id}")
def delete_equity_transaction(tx_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    tx = db.query(EquityTransaction).filter(EquityTransaction.id == tx_id).first()
    if not tx: raise HTTPException(status_code=404, detail="Transaction not found")
    db.delete(tx)
    db.commit()
    return {"message": "Transaction deleted"}

# ─── Payments & Invoices Clearing ────────────────────────────────────────────

from ..schemas.finance import PaymentCreate
from ..models.finance import LedgerEntryType

@router.post("/payments/customer")
def receive_customer_payment(payload: PaymentCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    # Create Ledger Entry Credit (Reduces customer balance owed to us)
    last_entry = db.query(LedgerEntry).filter(LedgerEntry.customer_id == payload.entity_id).order_by(LedgerEntry.id.desc()).first()
    prev_balance = last_entry.balance_after if last_entry else 0.0
    # Receiving payment decreases their debit balance
    new_balance = prev_balance - payload.amount
    
    le = LedgerEntry(
        date=payload.date,
        description=payload.notes or f"Payment Received: {payload.amount:.2f}",
        entry_type=LedgerEntryType.CREDIT,
        amount=payload.amount,
        balance_after=new_balance,
        customer_id=payload.entity_id,
        reference_type="PAYMENT"
    )
    db.add(le)

    # FIFO clears their unpaid sales
    unpaid_sales = db.query(Sale).filter(
        Sale.customer_id == payload.entity_id,
        Sale.paid_amount < Sale.total_amount,
        Sale.payment_status != SalePaymentStatus.PAID
    ).order_by(Sale.date.asc(), Sale.id.asc()).all()

    left_to_apply = payload.amount
    for s in unpaid_sales:
        if left_to_apply <= 0: break
        
        owed_on_invoice = s.total_amount - s.paid_amount
        if left_to_apply >= owed_on_invoice:
            s.paid_amount += owed_on_invoice
            s.payment_status = SalePaymentStatus.PAID
            left_to_apply -= owed_on_invoice
        else:
            s.paid_amount += left_to_apply
            s.payment_status = SalePaymentStatus.PARTIAL
            left_to_apply = 0.0

    db.commit()
    return {"message": "Payment processed successfully", "new_balance": new_balance}

@router.post("/payments/supplier")
def send_supplier_payment(payload: PaymentCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    # Create Ledger Entry Debit (Reduces our debt to supplier, which is traditionally a CREDIT balance, 
    # but in our system positive balance = we owe them).
    last_entry = db.query(LedgerEntry).filter(LedgerEntry.supplier_id == payload.entity_id).order_by(LedgerEntry.id.desc()).first()
    prev_balance = last_entry.balance_after if last_entry else 0.0
    new_balance = prev_balance - payload.amount
    
    le = LedgerEntry(
        date=payload.date,
        description=payload.notes or f"Payment Sent: {payload.amount:.2f}",
        entry_type=LedgerEntryType.DEBIT,
        amount=payload.amount,
        balance_after=new_balance,
        supplier_id=payload.entity_id,
        reference_type="PAYMENT"
    )
    db.add(le)

    # FIFO clears our unpaid purchases
    unpaid_purchases = db.query(Purchase).filter(
        Purchase.supplier_id == payload.entity_id,
        Purchase.paid_amount < Purchase.total_amount,
        Purchase.payment_status != PurchasePaymentStatus.PAID
    ).order_by(Purchase.date.asc(), Purchase.id.asc()).all()

    left_to_apply = payload.amount
    for p in unpaid_purchases:
        if left_to_apply <= 0: break
        
        owed_on_invoice = p.total_amount - p.paid_amount
        if left_to_apply >= owed_on_invoice:
            p.paid_amount += owed_on_invoice
            p.payment_status = PurchasePaymentStatus.PAID
            left_to_apply -= owed_on_invoice
        else:
            p.paid_amount += left_to_apply
            p.payment_status = PurchasePaymentStatus.PARTIAL
            left_to_apply = 0.0

    db.commit()
    return {"message": "Payment sent successfully", "new_balance": new_balance}
