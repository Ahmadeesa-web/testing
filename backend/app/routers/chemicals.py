from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import date
from ..database import get_db
from ..models import Chemical
from ..schemas.chemical import ChemicalCreate, ChemicalUpdate, ChemicalOut
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/chemicals", tags=["Chemicals"])

@router.get("/", response_model=List[ChemicalOut])
def list_chemicals(
    search: Optional[str] = Query(None),
    low_stock_only: bool = False,
    expiry_before: Optional[date] = None,
    db: Session = Depends(get_db),
    _=Depends(get_current_user)
):
    q = db.query(Chemical)
    if search:
        q = q.filter(Chemical.name.ilike(f"%{search}%"))
    if low_stock_only:
        q = q.filter(Chemical.quantity <= Chemical.low_stock_threshold)
    if expiry_before:
        q = q.filter(Chemical.expiry_date <= expiry_before)
    return q.order_by(Chemical.name).all()

@router.post("/", response_model=ChemicalOut, status_code=201)
def create_chemical(payload: ChemicalCreate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    chem = Chemical(**payload.model_dump())
    db.add(chem)
    db.commit()
    db.refresh(chem)
    return chem

@router.get("/{chemical_id}", response_model=ChemicalOut)
def get_chemical(chemical_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    chem = db.query(Chemical).filter(Chemical.id == chemical_id).first()
    if not chem:
        raise HTTPException(status_code=404, detail="Chemical not found")
    return chem

@router.put("/{chemical_id}", response_model=ChemicalOut)
def update_chemical(chemical_id: int, payload: ChemicalUpdate, db: Session = Depends(get_db), _=Depends(get_current_user)):
    chem = db.query(Chemical).filter(Chemical.id == chemical_id).first()
    if not chem:
        raise HTTPException(status_code=404, detail="Chemical not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(chem, field, value)
    db.commit()
    db.refresh(chem)
    return chem

@router.delete("/{chemical_id}")
def delete_chemical(chemical_id: int, db: Session = Depends(get_db), _=Depends(get_current_user)):
    chem = db.query(Chemical).filter(Chemical.id == chemical_id).first()
    if not chem:
        raise HTTPException(status_code=404, detail="Chemical not found")
    db.delete(chem)
    db.commit()
    return {"message": "Chemical deleted successfully"}

@router.get("/alerts/low-stock", response_model=List[ChemicalOut])
def low_stock_alerts(db: Session = Depends(get_db), _=Depends(get_current_user)):
    return db.query(Chemical).filter(Chemical.quantity <= Chemical.low_stock_threshold).all()

@router.get("/alerts/expiring-soon", response_model=List[ChemicalOut])
def expiring_soon(days: int = 30, db: Session = Depends(get_db), _=Depends(get_current_user)):
    from datetime import timedelta
    cutoff = date.today() + timedelta(days=days)
    return db.query(Chemical).filter(Chemical.expiry_date != None, Chemical.expiry_date <= cutoff).all()
