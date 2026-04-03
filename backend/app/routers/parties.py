from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from ..database import get_db
from ..models import Supplier, Customer
from ..schemas.party import SupplierCreate, SupplierUpdate, SupplierOut, CustomerCreate, CustomerUpdate, CustomerOut
from ..models import LedgerEntry
from ..utils.auth import get_current_user

supplier_router = APIRouter(prefix="/api/suppliers", tags=["Suppliers"])
customer_router = APIRouter(prefix="/api/customers", tags=["Customers"])

def _supplier_code(id: int) -> str:
    return f"SUPP-{id:04d}"

def _customer_code(id: int) -> str:
    return f"CUST-{id:04d}"

# ─── Suppliers ───────────────────────────────────────────────────────────────

from ..models.purchase import Purchase
from ..models.sale import Sale
from sqlalchemy import func
from ..models.finance import LedgerEntryType

def _hydrate_supplier(s: Supplier, db: Session):
    debits = db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0)).filter(
        LedgerEntry.supplier_id == s.id, LedgerEntry.entry_type == LedgerEntryType.DEBIT
    ).scalar()
    credits = db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0)).filter(
        LedgerEntry.supplier_id == s.id, LedgerEntry.entry_type == LedgerEntryType.CREDIT
    ).scalar()
    # Supplier: CREDITS (they billed us) - DEBITS (we paid them)
    s.balance = float(credits) - float(debits)
    
    tot_b = db.query(func.coalesce(func.sum(Purchase.total_amount), 0.0)).filter(Purchase.supplier_id == s.id).scalar()
    s.total_billed = float(tot_b)
    s.total_paid = s.total_billed - s.balance

def _hydrate_customer(c: Customer, db: Session):
    debits = db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0)).filter(
        LedgerEntry.customer_id == c.id, LedgerEntry.entry_type == LedgerEntryType.DEBIT
    ).scalar()
    credits = db.query(func.coalesce(func.sum(LedgerEntry.amount), 0.0)).filter(
        LedgerEntry.customer_id == c.id, LedgerEntry.entry_type == LedgerEntryType.CREDIT
    ).scalar()
    # Customer: DEBITS (we billed them) - CREDITS (they paid us)
    c.balance = float(debits) - float(credits)
    
    tot_b = db.query(func.coalesce(func.sum(Sale.total_amount), 0.0)).filter(Sale.customer_id == c.id).scalar()
    c.total_billed = float(tot_b)
    c.total_paid = c.total_billed - c.balance

@supplier_router.get("/", response_model=List[SupplierOut])
def list_suppliers(search: Optional[str] = Query(None), db: Session = Depends(get_db), _=Depends(get_current_user)):
    q = db.query(Supplier)
    if search:
        q = q.filter(Supplier.name.ilike(f"%{search}%"))
    suppliers = q.order_by(Supplier.name).all()

    if not suppliers:
        return []

    supplier_ids = [s.id for s in suppliers]

    # Bulk fetch debit/credit sums for ALL suppliers in one query each
    debit_rows = db.query(
        LedgerEntry.supplier_id, func.coalesce(func.sum(LedgerEntry.amount), 0.0)
    ).filter(
        LedgerEntry.supplier_id.in_(supplier_ids),
        LedgerEntry.entry_type == LedgerEntryType.DEBIT
    ).group_by(LedgerEntry.supplier_id).all()
    debits_map = {r[0]: float(r[1]) for r in debit_rows}

    credit_rows = db.query(
        LedgerEntry.supplier_id, func.coalesce(func.sum(LedgerEntry.amount), 0.0)
    ).filter(
        LedgerEntry.supplier_id.in_(supplier_ids),
        LedgerEntry.entry_type == LedgerEntryType.CREDIT
    ).group_by(LedgerEntry.supplier_id).all()
    credits_map = {r[0]: float(r[1]) for r in credit_rows}

    # Bulk fetch total billed per supplier
    billed_rows = db.query(
        Purchase.supplier_id, func.coalesce(func.sum(Purchase.total_amount), 0.0)
    ).filter(
        Purchase.supplier_id.in_(supplier_ids)
    ).group_by(Purchase.supplier_id).all()
    billed_map = {r[0]: float(r[1]) for r in billed_rows}

    for s in suppliers:
        debits = debits_map.get(s.id, 0.0)
        credits = credits_map.get(s.id, 0.0)
        s.balance = credits - debits
        s.total_billed = billed_map.get(s.id, 0.0)
        s.total_paid = s.total_billed - s.balance
        s.unique_code = _supplier_code(s.id)

    return suppliers

@supplier_router.post("/", response_model=SupplierOut, status_code=201)
def create_supplier(payload: SupplierCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    supplier = Supplier(**payload.model_dump())
    db.add(supplier)
    db.commit()
    db.refresh(supplier)
    supplier.balance = 0.0
    supplier.total_billed = 0.0
    supplier.total_paid = 0.0
    supplier.unique_code = _supplier_code(supplier.id)
    return supplier

@supplier_router.get("/{supplier_id}", response_model=SupplierOut)
def get_supplier(supplier_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    s = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    _hydrate_supplier(s, db)
    s.unique_code = _supplier_code(s.id)
    return s

@supplier_router.put("/{supplier_id}", response_model=SupplierOut)
def update_supplier(supplier_id: int, payload: SupplierUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    s = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    db.commit()
    db.refresh(s)
    _hydrate_supplier(s, db)
    s.unique_code = _supplier_code(s.id)
    return s

@supplier_router.delete("/{supplier_id}")
def delete_supplier(supplier_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    s = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Supplier not found")
    # Cascade: delete ledger entries, purchase items, then purchases
    from ..models.purchase import PurchaseItem
    purchases = db.query(Purchase).filter(Purchase.supplier_id == supplier_id).all()
    for p in purchases:
        db.query(PurchaseItem).filter(PurchaseItem.purchase_id == p.id).delete()
        db.delete(p)
    db.query(LedgerEntry).filter(LedgerEntry.supplier_id == supplier_id).delete()
    db.delete(s)
    db.commit()
    return {"message": "Supplier and all related records deleted"}

# ─── Customers ───────────────────────────────────────────────────────────────

@customer_router.get("/", response_model=List[CustomerOut])
def list_customers(search: Optional[str] = Query(None), db: Session = Depends(get_db), _=Depends(get_current_user)):
    q = db.query(Customer)
    if search:
        q = q.filter(Customer.name.ilike(f"%{search}%"))
    customers = q.order_by(Customer.name).all()

    if not customers:
        return []

    customer_ids = [c.id for c in customers]

    # Bulk fetch debit/credit sums for ALL customers in one query each
    debit_rows = db.query(
        LedgerEntry.customer_id, func.coalesce(func.sum(LedgerEntry.amount), 0.0)
    ).filter(
        LedgerEntry.customer_id.in_(customer_ids),
        LedgerEntry.entry_type == LedgerEntryType.DEBIT
    ).group_by(LedgerEntry.customer_id).all()
    debits_map = {r[0]: float(r[1]) for r in debit_rows}

    credit_rows = db.query(
        LedgerEntry.customer_id, func.coalesce(func.sum(LedgerEntry.amount), 0.0)
    ).filter(
        LedgerEntry.customer_id.in_(customer_ids),
        LedgerEntry.entry_type == LedgerEntryType.CREDIT
    ).group_by(LedgerEntry.customer_id).all()
    credits_map = {r[0]: float(r[1]) for r in credit_rows}

    # Bulk fetch total billed per customer
    billed_rows = db.query(
        Sale.customer_id, func.coalesce(func.sum(Sale.total_amount), 0.0)
    ).filter(
        Sale.customer_id.in_(customer_ids)
    ).group_by(Sale.customer_id).all()
    billed_map = {r[0]: float(r[1]) for r in billed_rows}

    for c in customers:
        debits = debits_map.get(c.id, 0.0)
        credits = credits_map.get(c.id, 0.0)
        c.balance = debits - credits
        c.total_billed = billed_map.get(c.id, 0.0)
        c.total_paid = c.total_billed - c.balance
        c.unique_code = _customer_code(c.id)

    return customers

@customer_router.post("/", response_model=CustomerOut, status_code=201)
def create_customer(payload: CustomerCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    customer = Customer(**payload.model_dump())
    db.add(customer)
    db.commit()
    db.refresh(customer)
    customer.balance = 0.0
    customer.total_billed = 0.0
    customer.total_paid = 0.0
    customer.unique_code = _customer_code(customer.id)
    return customer

@customer_router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(customer_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    _hydrate_customer(c, db)
    c.unique_code = _customer_code(c.id)
    return c

@customer_router.put("/{customer_id}", response_model=CustomerOut)
def update_customer(customer_id: int, payload: CustomerUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    _hydrate_customer(c, db)
    c.unique_code = _customer_code(c.id)
    return c

@customer_router.delete("/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer not found")
    # Cascade: delete ledger entries, sale items, then sales
    from ..models.sale import SaleItem
    sales = db.query(Sale).filter(Sale.customer_id == customer_id).all()
    for s in sales:
        db.query(SaleItem).filter(SaleItem.sale_id == s.id).delete()
        db.delete(s)
    db.query(LedgerEntry).filter(LedgerEntry.customer_id == customer_id).delete()
    db.delete(c)
    db.commit()
    return {"message": "Customer and all related records deleted"}
