from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date
import os
from ..database import get_db
from ..models import Sale, SaleItem, Chemical, Customer, LedgerEntry
from ..models.sale import PaymentStatus as SalePaymentStatus
from ..models.finance import LedgerEntryType
from ..schemas.sale import SaleCreate, SaleUpdate, SaleOut
from ..utils.auth import get_current_user
from ..utils.pdf import generate_invoice_pdf

router = APIRouter(prefix="/api/sales", tags=["Sales"])

def _invoice_number(sale_id: int) -> str:
    return f"INV-{str(sale_id).zfill(5)}"

def _build_sale_out(sale: Sale) -> dict:
    items = []
    for item in sale.items:
        items.append({
            "id": item.id,
            "chemical_id": item.chemical_id,
            "chemical_name": item.chemical.name if item.chemical else None,
            "quantity": item.quantity,
            "unit_price": item.unit_price,
            "cost_price_snapshot": item.cost_price_snapshot,
            "discount": item.discount,
            "total_price": item.total_price,
        })
    return {
        "id": sale.id,
        "customer_id": sale.customer_id,
        "customer_name": sale.customer.name if sale.customer else None,
        "date": sale.date,
        "invoice_number": sale.invoice_number,
        "total_amount": sale.total_amount,
        "discount_amount": sale.discount_amount,
        "paid_amount": sale.paid_amount,
        "payment_status": sale.payment_status,
        "notes": sale.notes,
        "items": items,
    }

@router.get("/", response_model=List[SaleOut])
def list_sales(
    customer_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    q = db.query(Sale)
    if customer_id:
        q = q.filter(Sale.customer_id == customer_id)
    if from_date:
        q = q.filter(Sale.date >= from_date)
    if to_date:
        q = q.filter(Sale.date <= to_date)
    return [_build_sale_out(s) for s in q.order_by(Sale.date.desc()).all()]

@router.post("/", response_model=SaleOut, status_code=201)
def create_sale(payload: SaleCreate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    customer = db.query(Customer).filter(Customer.id == payload.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    # Validate stock and calculate totals
    total = 0.0
    item_rows = []
    for item_data in payload.items:
        chem = db.query(Chemical).filter(Chemical.id == item_data.chemical_id).first()
        if not chem:
            raise HTTPException(status_code=404, detail=f"Chemical {item_data.chemical_id} not found")
        if chem.quantity < item_data.quantity:
            raise HTTPException(status_code=400, detail=f"Insufficient stock for {chem.name}. Available: {chem.quantity} {chem.unit}")
        line_total = (item_data.quantity * item_data.unit_price) - item_data.discount
        total += line_total
        item_rows.append((chem, item_data, line_total))

    final_total = total - payload.discount_amount

    # Determine payment status
    if payload.paid_amount >= final_total:
        pstatus = SalePaymentStatus.PAID
    elif payload.paid_amount > 0:
        pstatus = SalePaymentStatus.PARTIAL
    else:
        pstatus = SalePaymentStatus.UNPAID

    sale = Sale(
        customer_id=payload.customer_id,
        date=payload.date,
        total_amount=final_total,
        discount_amount=payload.discount_amount,
        paid_amount=payload.paid_amount,
        payment_status=pstatus,
        notes=payload.notes,
    )
    db.add(sale)
    db.flush()

    sale.invoice_number = _invoice_number(sale.id)

    # Create items and deduct stock
    for chem, item_data, line_total in item_rows:
        si = SaleItem(
            sale_id=sale.id,
            chemical_id=chem.id,
            quantity=item_data.quantity,
            unit_price=item_data.unit_price,
            cost_price_snapshot=chem.cost_price,  # snapshot for COGS
            discount=item_data.discount,
            total_price=line_total,
        )
        db.add(si)
        chem.quantity -= item_data.quantity  # deduct stock

    # Customer ledger entry (customer owes us → debit customer)
    last_entry = db.query(LedgerEntry).filter(
        LedgerEntry.customer_id == payload.customer_id
    ).order_by(LedgerEntry.id.desc()).first()
    prev_balance = last_entry.balance_after if last_entry else 0.0
    new_balance = prev_balance + final_total

    # Build items summary for ledger description
    item_names = ", ".join([chem.name for chem, _, _ in item_rows])

    ledger_entry = LedgerEntry(
        date=payload.date,
        description=f"Invoice {sale.invoice_number} | Items: {item_names}",
        entry_type=LedgerEntryType.DEBIT,
        amount=final_total,
        balance_after=new_balance,
        customer_id=payload.customer_id,
        reference_type="SALE",
        reference_id=sale.id,
    )
    db.add(ledger_entry)

    if payload.paid_amount > 0:
        paid_balance = new_balance - payload.paid_amount
        payment_entry = LedgerEntry(
            date=payload.date,
            description=f"Payment received for {sale.invoice_number}",
            entry_type=LedgerEntryType.CREDIT,
            amount=payload.paid_amount,
            balance_after=paid_balance,
            customer_id=payload.customer_id,
            reference_type="PAYMENT",
            reference_id=sale.id,
        )
        db.add(payment_entry)

    db.commit()
    db.refresh(sale)
    return _build_sale_out(sale)

@router.get("/{sale_id}", response_model=SaleOut)
def get_sale(sale_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    s = db.query(Sale).filter(Sale.id == sale_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sale not found")
    return _build_sale_out(s)

@router.patch("/{sale_id}", response_model=SaleOut)
def update_sale_payment(sale_id: int, payload: SaleUpdate, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    s = db.query(Sale).filter(Sale.id == sale_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sale not found")
    old_paid = s.paid_amount
    new_data = payload.model_dump(exclude_unset=True)
    
    # If explicitly marking as PAID, ensure paid_amount reflects total_amount
    if new_data.get("payment_status") == SalePaymentStatus.PAID and "paid_amount" not in new_data:
        new_data["paid_amount"] = s.total_amount
        
    for k, v in new_data.items():
        setattr(s, k, v)
        
    diff = s.paid_amount - old_paid
    if diff != 0:
        # Update ledger
        last_entry = db.query(LedgerEntry).filter(LedgerEntry.customer_id == s.customer_id).order_by(LedgerEntry.id.desc()).first()
        prev_balance = last_entry.balance_after if last_entry else 0.0
        
        # Payment by customer (CREDIT) reduces their debt (DEBIT balance)
        # If diff > 0 (they paid more), new_balance = old - diff
        # If diff < 0 (payment reversed), new_balance = old + |diff|
        new_balance = prev_balance - diff
        
        le = LedgerEntry(
            date=date.today(),
            description=f"Payment Adjustment for {s.invoice_number}",
            entry_type=LedgerEntryType.CREDIT if diff > 0 else LedgerEntryType.DEBIT,
            amount=abs(diff),
            balance_after=new_balance,
            customer_id=s.customer_id,
            reference_type="PAYMENT",
            reference_id=s.id,
        )
        db.add(le)
        
    db.commit()
    db.refresh(s)
    return _build_sale_out(s)

@router.get("/{sale_id}/invoice/pdf")
def download_invoice(sale_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    s = db.query(Sale).filter(Sale.id == sale_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sale not found")
    pdf_path = generate_invoice_pdf(_build_sale_out(s))
    return FileResponse(pdf_path, media_type="application/pdf", filename=f"{s.invoice_number}.pdf")

@router.delete("/{sale_id}")
def delete_sale(sale_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    s = db.query(Sale).filter(Sale.id == sale_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Sale not found")
    for item in s.items:
        chem = db.query(Chemical).filter(Chemical.id == item.chemical_id).first()
        if chem:
            chem.quantity += item.quantity  # restore stock
    db.delete(s)
    db.commit()
    return {"message": "Sale deleted and stock restored"}
