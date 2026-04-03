from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from apscheduler.schedulers.background import BackgroundScheduler
import shutil, os
from datetime import datetime

from .database import engine, Base
from . import models  # noqa: ensures all models are registered

# Import all model modules so Base picks them up
from .models import user, chemical, party, purchase, sale, finance  # noqa

from .routers import auth, chemicals, parties, purchases, sales, finance as finance_router, backup, search, export, settings as settings_router
from .config import settings

# ─── Create Tables ────────────────────────────────────────────────────────────
Base.metadata.create_all(bind=engine)

# ─── App ──────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="ChemERP API",
    description="Professional ERP System for Chemical Business Management",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

# ─── CORS ─────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(chemicals.router)
app.include_router(parties.supplier_router)
app.include_router(parties.customer_router)
app.include_router(purchases.router)
app.include_router(sales.router)
app.include_router(finance_router.router)
app.include_router(backup.router)
app.include_router(search.router)
app.include_router(export.router)
app.include_router(settings_router.router)

# ─── Auto Daily Backup ────────────────────────────────────────────────────────
def auto_backup():
    db_path = settings.DATABASE_URL.replace("sqlite:///", "")
    if os.path.exists(db_path):
        os.makedirs(settings.BACKUP_DIR, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        shutil.copy2(db_path, os.path.join(settings.BACKUP_DIR, f"auto_backup_{ts}.db"))
        print(f"[Auto Backup] Created at {ts}")

scheduler = BackgroundScheduler()
scheduler.add_job(auto_backup, "cron", hour=2, minute=0)  # 2 AM daily
scheduler.start()

# ─── Seed Admin User ──────────────────────────────────────────────────────────
@app.on_event("startup")
def seed_admin():
    from .database import SessionLocal
    from .models.user import User, UserRole
    from .utils.auth import get_password_hash
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.email == "admin@chemerp.com").first():
            admin = User(
                name="System Admin",
                email="admin@chemerp.com",
                hashed_password=get_password_hash("admin123"),
                role=UserRole.ADMIN,
                is_active=True,
            )
            db.add(admin)
            db.commit()
            print("[Seed] Admin user created: admin@chemerp.com / admin123")
    finally:
        db.close()

# ─── Health Check ─────────────────────────────────────────────────────────────
@app.get("/api/health")
def health():
    return {"status": "ok", "app": "ChemERP", "version": "1.0.0"}

