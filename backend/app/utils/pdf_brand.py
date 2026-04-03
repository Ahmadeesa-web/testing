"""
Shared logo/watermark helpers used by ALL PDF generators.
Reads the uploaded logo from the uploads directory.
"""
import os
from typing import Optional
from reportlab.lib import colors
from reportlab.lib.units import cm

UPLOADS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "uploads")
LOGO_PATH = os.path.join(UPLOADS_DIR, "company_logo.png")
COMPANY_FILE = os.path.join(UPLOADS_DIR, "company_info.json")


def get_company_info() -> dict:
    import json
    if os.path.exists(COMPANY_FILE):
        with open(COMPANY_FILE, "r") as f:
            return json.load(f)
    return {"name": "CHEM ERP", "tagline": "Chemical Business Management System"}


def get_logo_path() -> Optional[str]:
    return LOGO_PATH if os.path.exists(LOGO_PATH) else None


def draw_watermark(canvas, doc):
    """Called on every page to draw the logo as a faded watermark in the center."""
    logo = get_logo_path()
    if not logo:
        return
    canvas.saveState()
    # Center of A4
    page_w, page_h = doc.pagesize
    img_w = 12 * cm
    img_h = 12 * cm
    x = (page_w - img_w) / 2
    y = (page_h - img_h) / 2
    canvas.setFillAlpha(0.07)  # Very faint watermark
    canvas.drawImage(logo, x, y, width=img_w, height=img_h, preserveAspectRatio=True, mask="auto")
    canvas.restoreState()


def draw_page_header(canvas, doc):
    """
    Draws the company logo (or company name text) in the top-left of every page,
    plus a faded watermark in the background.
    """
    draw_watermark(canvas, doc)
    logo = get_logo_path()
    company = get_company_info()
    canvas.saveState()
    page_w, page_h = doc.pagesize
    if logo:
        logo_h = 1.4 * cm
        logo_w = 4 * cm
        canvas.drawImage(logo, 1.5 * cm, page_h - 2 * cm, width=logo_w, height=logo_h,
                         preserveAspectRatio=True, mask="auto")
    else:
        canvas.setFont("Helvetica-Bold", 13)
        canvas.setFillColor(colors.HexColor("#1a1a2e"))
        canvas.drawString(1.5 * cm, page_h - 1.8 * cm, company.get("name", "CHEM ERP"))
    canvas.restoreState()
