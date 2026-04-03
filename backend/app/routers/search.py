from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
from ..database import get_db
from ..models import Chemical, Supplier, Customer, Sale
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/search", tags=["Search"])

@router.get("/global")
def global_search(
    q: str = Query(..., min_length=1),
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    term = f"%{q}%"

    chemicals = db.query(Chemical).filter(Chemical.name.ilike(term)).limit(5).all()
    suppliers = db.query(Supplier).filter(Supplier.name.ilike(term)).limit(5).all()
    customers = db.query(Customer).filter(Customer.name.ilike(term)).limit(5).all()
    invoices = db.query(Sale).filter(Sale.invoice_number.ilike(term)).limit(5).all()

    return {
        "chemicals": [{"id": c.id, "name": c.name, "type": "chemical"} for c in chemicals],
        "suppliers": [{"id": s.id, "name": s.name, "type": "supplier"} for s in suppliers],
        "customers": [{"id": c.id, "name": c.name, "type": "customer"} for c in customers],
        "invoices": [{"id": i.id, "name": i.invoice_number, "type": "invoice"} for i in invoices],
    }
