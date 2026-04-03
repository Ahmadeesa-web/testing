import sys
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.database import SessionLocal
from app.models.user import User
from app.utils.auth import verify_password

def test_verify():
    db = SessionLocal()
    user = db.query(User).filter(User.email == "admin@chemerp.com").first()
    if user:
        print(f"User: {user.email}")
        print(f"Hashed: {user.hashed_password}")
        success = verify_password("admin123", user.hashed_password)
        print(f"Verified: {success}")
    else:
        print("User not found")
    db.close()

if __name__ == "__main__":
    test_verify()
