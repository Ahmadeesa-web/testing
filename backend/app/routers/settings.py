import os
import json
import shutil
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from ..utils.auth import get_current_user

router = APIRouter(prefix="/api/settings", tags=["Settings"])

UPLOADS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "uploads")
os.makedirs(UPLOADS_DIR, exist_ok=True)

LOGO_PATH = os.path.join(UPLOADS_DIR, "company_logo.png")
COMPANY_FILE = os.path.join(UPLOADS_DIR, "company_info.json")

def get_company_info() -> dict:
    if os.path.exists(COMPANY_FILE):
        with open(COMPANY_FILE, "r") as f:
            return json.load(f)
    return {"name": "CHEM ERP", "tagline": "Chemical Business Management System"}

@router.get("/company")
def get_company(_=Depends(get_current_user)):
    info = get_company_info()
    info["has_logo"] = os.path.exists(LOGO_PATH)
    return info

@router.post("/company")
def update_company(payload: dict, _=Depends(get_current_user)):
    with open(COMPANY_FILE, "w") as f:
        json.dump(payload, f)
    return {"message": "Company info updated"}

@router.post("/logo")
async def upload_logo(file: UploadFile = File(...), _=Depends(get_current_user)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Only image files are allowed")
    # Save directly as company_logo.png (convert on the fly if needed)
    import tempfile
    suffix = "." + (file.filename.split(".")[-1] if "." in file.filename else "png")
    tmp_path = os.path.join(UPLOADS_DIR, "tmp_logo" + suffix)
    with open(tmp_path, "wb") as f:
        shutil.copyfileobj(file.file, f)
    # Convert to PNG using PIL if available, else just rename
    try:
        from PIL import Image
        img = Image.open(tmp_path).convert("RGBA")
        img.save(LOGO_PATH, "PNG")
        os.remove(tmp_path)
    except Exception:
        os.rename(tmp_path, LOGO_PATH)
    return {"message": "Logo uploaded successfully"}

@router.delete("/logo")
def delete_logo(_=Depends(get_current_user)):
    if os.path.exists(LOGO_PATH):
        os.remove(LOGO_PATH)
    return {"message": "Logo removed"}

@router.get("/logo")
def serve_logo():
    if not os.path.exists(LOGO_PATH):
        raise HTTPException(status_code=404, detail="No logo uploaded")
    return FileResponse(LOGO_PATH, media_type="image/png")
