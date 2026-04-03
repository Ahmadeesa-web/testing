import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.database import SessionLocal, engine, Base
from app.models.user import User, UserRole
from app.utils.auth import get_password_hash

def reset_users():
    # Re-create tables just in case
    User.__table__.drop(engine, checkfirst=True)
    User.__table__.create(engine)
    
    db = SessionLocal()
    print("Creating fresh admin user...")
    admin = User(
        name="System Admin",
        email="admin@chemerp.com",
        hashed_password=get_password_hash("admin123"),
        role=UserRole.ADMIN,
        permissions=[],
        is_active=True
    )
    db.add(admin)
    db.commit()
    print("Done! User created: admin@chemerp.com / admin123")
    db.close()

if __name__ == "__main__":
    reset_users()
