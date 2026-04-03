import os
import shutil
import sqlite3
from datetime import datetime
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from ..config import settings
from ..utils.auth import get_current_user
from fastapi import Depends

router = APIRouter(prefix="/api/backup", tags=["Backup"])

BACKUP_DIR = settings.BACKUP_DIR
os.makedirs(BACKUP_DIR, exist_ok=True)

def _get_db_path() -> str:
    # Extract path from sqlite:///./chem_erp.db
    return settings.DATABASE_URL.replace("sqlite:///", "")

@router.post("/create")
def create_backup(_=Depends(get_current_user)):
    db_path = _get_db_path()
    if not os.path.exists(db_path):
        raise HTTPException(status_code=404, detail="Database file not found")

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_filename = f"chem_erp_backup_{timestamp}.db"
    backup_path = os.path.join(BACKUP_DIR, backup_filename)

    shutil.copy2(db_path, backup_path)
    return {
        "message": "Backup created successfully",
        "filename": backup_filename,
        "path": backup_path,
        "size_bytes": os.path.getsize(backup_path),
        "created_at": timestamp,
    }

@router.get("/list")
def list_backups(_=Depends(get_current_user)):
    backups = []
    if os.path.exists(BACKUP_DIR):
        for f in sorted(os.listdir(BACKUP_DIR), reverse=True):
            if f.endswith(".db"):
                fpath = os.path.join(BACKUP_DIR, f)
                backups.append({
                    "filename": f,
                    "size_bytes": os.path.getsize(fpath),
                    "created_at": datetime.fromtimestamp(os.path.getmtime(fpath)).isoformat(),
                })
    return backups

@router.get("/download/{filename}")
def download_backup(filename: str, _=Depends(get_current_user)):
    backup_path = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(backup_path):
        raise HTTPException(status_code=404, detail="Backup file not found")
    return FileResponse(backup_path, media_type="application/octet-stream", filename=filename)

@router.post("/restore/{filename}")
def restore_backup(filename: str, _=Depends(get_current_user)):
    backup_path = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(backup_path):
        raise HTTPException(status_code=404, detail="Backup file not found")

    db_path = _get_db_path()
    # Validate backup is a valid SQLite file
    try:
        conn = sqlite3.connect(backup_path)
        conn.execute("SELECT name FROM sqlite_master LIMIT 1")
        conn.close()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid backup file")

    shutil.copy2(backup_path, db_path)
    return {"message": f"Database restored from {filename}. Please restart the server."}

@router.delete("/{filename}")
def delete_backup(filename: str, _=Depends(get_current_user)):
    backup_path = os.path.join(BACKUP_DIR, filename)
    if not os.path.exists(backup_path):
        raise HTTPException(status_code=404, detail="Backup file not found")
    os.remove(backup_path)
    return {"message": "Backup deleted"}

# ─── Reset Software ────────────────────────────────────────────────────────────

from pydantic import BaseModel
from sqlalchemy.orm import Session
from ..database import get_db

class ResetRequest(BaseModel):
    security_phrase: str

RESET_PHRASE = "RESET-CHEMERP-CONFIRM"

@router.post("/reset-software")
def reset_software(payload: ResetRequest, db: Session = Depends(get_db), _=Depends(get_current_user)):
    if payload.security_phrase != RESET_PHRASE:
        raise HTTPException(status_code=403, detail="Incorrect security phrase. Reset aborted.")

    # Auto-backup first
    db_path = _get_db_path()
    if os.path.exists(db_path):
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_filename = f"pre_reset_backup_{timestamp}.db"
        shutil.copy2(db_path, os.path.join(BACKUP_DIR, backup_filename))

    # Wipe all business data tables via raw SQL (preserves table structure)
    raw = db.connection()
    raw.execute("DELETE FROM sale_items")
    raw.execute("DELETE FROM purchase_items")
    raw.execute("DELETE FROM sales")
    raw.execute("DELETE FROM purchases")
    raw.execute("DELETE FROM ledger_entries")
    raw.execute("DELETE FROM expenses")
    raw.execute("DELETE FROM expense_categories")
    raw.execute("DELETE FROM equity_transactions")
    raw.execute("DELETE FROM chemicals")
    raw.execute("DELETE FROM customers")
    raw.execute("DELETE FROM suppliers")
    # Keep users — only delete non-admin users if desired (keep admin)
    db.commit()

    return {"message": "Software reset complete. All business data cleared. Admin account preserved. A backup was saved automatically before reset."}

