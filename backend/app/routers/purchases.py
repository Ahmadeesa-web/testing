from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date
from ..database import get_db
from ..models import Purchase, PurchaseItem, Chemical, Supplier, LedgerEntry
from ..models.purchase import PaymentStatus as PurchasePaymentStatus
from ..models.finance import LedgerEntryType
from ..schemas.purchase import PurchaseCreate, PurchaseUpdate, PurchaseOut, PurchaseItemOut
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/purchases", tags=["Purchases"])

def _build_purchase_out(purchase: Purchase) -> dict:
    items = []
    for item in purchase.items:
        items.append({
            "id": item.id,
            "chemical_id": item.chemical_id,
            "chemical_name": item.chemical.name if item.chemical else None,
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "total_price": item.total_price,
        })
    return {
        "id": purchase.id,
        "supplier_id": purchase.supplier_id,
        "supplier_name": purchase.supplier.name if purchase.supplier else None,
        "date": purchase.date,
        "invoice_number": purchase.invoice_number,
        "total_amount": purchase.total_amount,
        "paid_amount": purchase.paid_amount,
        "payment_status": purchase.payment_status,
        "notes": purchase.notes,
        "items": items,
    }

@router.get("/", response_model=List[PurchaseOut])
def list_purchases(
    supplier_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    q = db.query(Purchase)
    if supplier_id:
        q = q.filter(Purchase.supplier_id == supplier_id)
    if from_date:
        q = q.filter(Purchase.date >= from_date)
    if to_date:
        q = q.filter(Purchase.date <= to_date)
    purchases = q.order_by(Purchase.date.desc()).all()
    return [_build_purchase_out(p) for p in purchases]

@router.post("/", response_model=PurchaseOut, status_code=201)
def create_purchase(payload: PurchaseCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    supplier = db.query(Supplier).filter(Supplier.id == payload.supplier_id).first()
    if not supplier:
        raise HTTPException(status_code=404, detail="Supplier not found")

    # Calculate total
    total = 0.0
    item_rows = []
    for item_data in payload.items:
        chem = db.query(Chemical).filter(Chemical.id == item_data.chemical_id).first()
        if not chem:
            raise HTTPException(status_code=404, detail=f"Chemical {item_data.chemical_id} not found")
        line_total = item_data.quantity * item_data.unit_price
        total += line_total
        item_rows.append((chem, item_data, line_total))

    # Determine payment status
    if payload.paid_amount >= total:
        status = PurchasePaymentStatus.PAID
    elif payload.paid_amount > 0:
        status = PurchasePaymentStatus.PARTIAL
    else:
        status = PurchasePaymentStatus.UNPAID

    purchase = Purchase(
        supplier_id=payload.supplier_id,
        date=payload.date,
        invoice_number=payload.invoice_number,
        total_amount=total,
        paid_amount=payload.paid_amount,
        payment_status=status,
        notes=payload.notes,
    )
    db.add(purchase)
    db.flush()  # get purchase.id

    # Create items & update stock
    for chem, item_data, line_total in item_rows:
        pi = PurchaseItem(
            purchase_id=purchase.id,
            chemical_id=chem.id,
            quantity=item_data.quantity,
            unit_price=item_data.unit_price,
            total_price=line_total,
        )
        db.add(pi)
        chem.quantity += item_data.quantity  # increase stock

    # Supplier ledger entry (we owe supplier → credit supplier)
    last_entry = db.query(LedgerEntry).filter(
        LedgerEntry.supplier_id == payload.supplier_id
    ).order_by(LedgerEntry.id.desc()).first()
    prev_balance = last_entry.balance_after if last_entry else 0.0
    new_balance = prev_balance + total  # positive = we owe them

    # Build items summary for ledger description
    item_names = ", ".join([chem.name for chem, _, _ in item_rows])

    ledger_entry = LedgerEntry(
        date=payload.date,
        description=f"Purchase #{purchase.id} from {supplier.name} | Items: {item_names}",
        entry_type=LedgerEntryType.CREDIT,
        amount=total,
        balance_after=new_balance,
        supplier_id=payload.supplier_id,
        reference_type="PURCHASE",
        reference_id=purchase.id,
    )
    db.add(ledger_entry)

    # If partial payment, add debit entry for paid amount
    if payload.paid_amount > 0:
        paid_balance = new_balance - payload.paid_amount
        payment_entry = LedgerEntry(
            date=payload.date,
            description=f"Payment for Purchase #{purchase.id}",
            entry_type=LedgerEntryType.DEBIT,
            amount=payload.paid_amount,
            balance_after=paid_balance,
            supplier_id=payload.supplier_id,
            reference_type="PAYMENT",
            reference_id=purchase.id,
        )
        db.add(payment_entry)

    db.commit()
    db.refresh(purchase)
    return _build_purchase_out(purchase)

@router.get("/{purchase_id}", response_model=PurchaseOut)
def get_purchase(purchase_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    p = db.query(Purchase).filter(Purchase.id == purchase_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Purchase not found")
    return _build_purchase_out(p)

@router.patch("/{purchase_id}", response_model=PurchaseOut)
def update_purchase_payment(purchase_id: int, payload: PurchaseUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    p = db.query(Purchase).filter(Purchase.id == purchase_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Purchase not found")
    old_paid = p.paid_amount
    new_data = payload.model_dump(exclude_unset=True)
    
    # If explicitly marking as PAID, ensure paid_amount reflects total_amount
    if new_data.get("payment_status") == PurchasePaymentStatus.PAID and "paid_amount" not in new_data:
        new_data["paid_amount"] = p.total_amount
        
    for k, v in new_data.items():
        setattr(p, k, v)
        
    diff = p.paid_amount - old_paid
    if diff != 0:
        # Update ledger
        last_entry = db.query(LedgerEntry).filter(LedgerEntry.supplier_id == p.supplier_id).order_by(LedgerEntry.id.desc()).first()
        prev_balance = last_entry.balance_after if last_entry else 0.0
        
        # Payment to supplier (DEBIT) reduces our debt (CREDIT balance)
        new_balance = prev_balance - diff
        
        le = LedgerEntry(
            date=date.today(),
            description=f"Payment Adjustment for Purchase Invoice {p.invoice_number}",
            entry_type=LedgerEntryType.DEBIT if diff > 0 else LedgerEntryType.CREDIT,
            amount=abs(diff),
            balance_after=new_balance,
            supplier_id=p.supplier_id,
            reference_type="PAYMENT",
            reference_id=p.id,
        )
        db.add(le)
        
    db.commit()
    db.refresh(p)
    return _build_purchase_out(p)

@router.delete("/{purchase_id}")
def delete_purchase(purchase_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    p = db.query(Purchase).filter(Purchase.id == purchase_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Purchase not found")
    # Reverse stock
    for item in p.items:
        chem = db.query(Chemical).filter(Chemical.id == item.chemical_id).first()
        if chem:
            chem.quantity -= item.quantity
    db.delete(p)
    db.commit()
    return {"message": "Purchase deleted and stock reversed"}
