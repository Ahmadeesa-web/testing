"""
Professional Invoice / Bill PDF generator.
"""
import os
from datetime import date
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, mm
from reportlab.lib.enums import TA_LEFT, TA_RIGHT, TA_CENTER
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle,
    Paragraph, Spacer, HRFlowable
)
from reportlab.platypus import Image as RLImage

from .pdf_brand import get_logo_path, get_company_info, draw_watermark

INVOICES_DIR = "./invoices"
os.makedirs(INVOICES_DIR, exist_ok=True)

# ── Palette ───────────────────────────────────────────────────────────────────
C_DARK    = colors.HexColor("#1e293b")
C_ACCENT  = colors.HexColor("#2563eb")
C_MUTED   = colors.HexColor("#64748b")
C_BORDER  = colors.HexColor("#e2e8f0")
C_ODD     = colors.white
C_EVEN    = colors.HexColor("#f8fafc")
C_RED     = colors.HexColor("#dc2626")
C_GREEN   = colors.HexColor("#16a34a")

PAGE_W, PAGE_H = A4
MARGIN = 2 * cm
CONTENT_W = PAGE_W - 2 * MARGIN


def _s(name, **kw):
    base = getSampleStyleSheet()
    defaults = dict(parent=base["Normal"], wordWrap="CJK")
    defaults.update(kw)
    return ParagraphStyle(name, **defaults)


def generate_invoice_pdf(sale_data: dict) -> str:
    invoice_number = sale_data.get("invoice_number", "INV-00000")
    filename = os.path.join(INVOICES_DIR, f"{invoice_number}.pdf")

    company   = get_company_info()
    logo_path = get_logo_path()

    doc = SimpleDocTemplate(
        filename, pagesize=A4,
        rightMargin=MARGIN, leftMargin=MARGIN,
        topMargin=MARGIN, bottomMargin=MARGIN
    )

    elements = []

    # ── TOP HEADER: logo left | invoice label right ───────────────────────────
    if logo_path:
        logo_cell = RLImage(logo_path, width=5*cm, height=2*cm, kind="proportional")
    else:
        logo_cell = Paragraph(
            company.get("name", "CHEM ERP"),
            _s("CoN", fontSize=20, fontName="Helvetica-Bold", textColor=C_DARK)
        )

    inv_label = Paragraph(
        "INVOICE",
        _s("InvLbl", fontSize=28, fontName="Helvetica-Bold",
           textColor=C_ACCENT, alignment=TA_RIGHT)
    )

    header_table = Table(
        [[logo_cell, inv_label]],
        colWidths=[CONTENT_W * 0.55, CONTENT_W * 0.45]
    )
    header_table.setStyle(TableStyle([
        ("VALIGN",  (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN",   (1, 0), (1, 0),   "RIGHT"),
        ("LEFTPADDING",  (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("TOPPADDING",   (0, 0), (-1, -1), 0),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 0),
    ]))
    elements.append(header_table)
    elements.append(Spacer(1, 3))

    tag = company.get("tagline", "")
    if tag:
        elements.append(Paragraph(tag, _s("Tag", fontSize=8, textColor=C_MUTED)))
    elements.append(Spacer(1, 4))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=C_ACCENT, spaceAfter=8))

    # ── META TABLE: invoice details ───────────────────────────────────────────
    lbl = _s("Lbl", fontSize=8, fontName="Helvetica-Bold", textColor=C_MUTED)
    val = _s("Val", fontSize=9, fontName="Helvetica-Bold", textColor=C_DARK)
    val_r = _s("ValR", fontSize=9, fontName="Helvetica", textColor=C_DARK)

    inv_no   = sale_data.get("invoice_number", "-")
    inv_date = str(sale_data.get("date", date.today()))
    cust     = sale_data.get("customer_name", "-")
    status   = sale_data.get("payment_status", "-")
    status_color = C_GREEN if status == "PAID" else C_RED if status == "UNPAID" else C_ACCENT
    status_para = Paragraph(f"<font color='#{status_color.hexval()[2:]}'>{status}</font>", val)

    meta = Table([
        [Paragraph("Invoice No.", lbl), Paragraph(inv_no, val),
         Paragraph("Date", lbl),        Paragraph(inv_date, val_r)],
        [Paragraph("Customer",   lbl),  Paragraph(cust, val),
         Paragraph("Status",     lbl),  status_para],
    ], colWidths=[2.5*cm, CONTENT_W*0.38, 2.5*cm, CONTENT_W*0.25])
    meta.setStyle(TableStyle([
        ("LEFTPADDING",  (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING",   (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 4),
        ("LINEBELOW",    (0, 0), (-1, 0),  0.3, C_BORDER),
        ("BACKGROUND",   (0, 0), (-1, -1), C_EVEN),
        ("BOX",          (0, 0), (-1, -1), 0.5, C_BORDER),
        ("VALIGN",       (0, 0), (-1, -1), "MIDDLE"),
    ]))
    elements.append(meta)
    elements.append(Spacer(1, 12))

    # ── ITEMS TABLE ───────────────────────────────────────────────────────────
    hdr_s = _s("H", fontSize=8, fontName="Helvetica-Bold",
                textColor=colors.white, alignment=TA_CENTER)
    num_s = _s("N", fontSize=8, textColor=C_DARK, alignment=TA_RIGHT)
    str_s = _s("S", fontSize=8, textColor=C_DARK)
    idx_s = _s("I", fontSize=8, textColor=C_MUTED, alignment=TA_CENTER)

    # Column widths: #, Chemical name, Qty, Unit Price, Discount, Total
    COL_W = [0.8*cm, CONTENT_W - 0.8*cm - 2*cm - 3*cm - 2.5*cm - 3*cm,
             2*cm, 3*cm, 2.5*cm, 3*cm]

    items_data = [[
        Paragraph("#",          hdr_s),
        Paragraph("Chemical",   hdr_s),
        Paragraph("Qty",        _s("HR", fontSize=8, fontName="Helvetica-Bold", textColor=colors.white, alignment=TA_RIGHT)),
        Paragraph("Unit Price", _s("HR", fontSize=8, fontName="Helvetica-Bold", textColor=colors.white, alignment=TA_RIGHT)),
        Paragraph("Discount",   _s("HR", fontSize=8, fontName="Helvetica-Bold", textColor=colors.white, alignment=TA_RIGHT)),
        Paragraph("Total",      _s("HR", fontSize=8, fontName="Helvetica-Bold", textColor=colors.white, alignment=TA_RIGHT)),
    ]]

    items = sale_data.get("items", [])
    for i, item in enumerate(items, 1):
        row_bg = C_ODD if i % 2 == 1 else C_EVEN
        items_data.append([
            Paragraph(str(i), idx_s),
            Paragraph(item.get("chemical_name", ""), str_s),
            Paragraph(f"{item.get('quantity', 0):.2f}", num_s),
            Paragraph(f"PKR {item.get('unit_price', 0):,.2f}", num_s),
            Paragraph(f"PKR {item.get('discount', 0):,.2f}", num_s),
            Paragraph(f"PKR {item.get('total_price', 0):,.2f}", num_s),
        ])

    items_table = Table(items_data, colWidths=COL_W, repeatRows=1)
    n = len(items_data)
    row_styles = [
        ("BACKGROUND", (0, i), (-1, i), C_ODD if i % 2 == 1 else C_EVEN)
        for i in range(1, n)
    ]
    items_table.setStyle(TableStyle([
        ("BACKGROUND",   (0, 0), (-1, 0), C_DARK),
        ("TOPPADDING",   (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 7),
        ("LEFTPADDING",  (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("LINEBELOW",    (0, 0), (-1, 0),  1,   C_ACCENT),
        ("LINEBELOW",    (0, 1), (-1, -1), 0.3, C_BORDER),
        ("BOX",          (0, 0), (-1, -1), 0.5, C_BORDER),
        ("VALIGN",       (0, 0), (-1, -1), "MIDDLE"),
    ] + row_styles))
    elements.append(items_table)
    elements.append(Spacer(1, 10))

    # ── TOTALS ────────────────────────────────────────────────────────────────
    total    = sale_data.get("total_amount", 0)
    discount = sale_data.get("discount_amount", 0)
    paid     = sale_data.get("paid_amount", 0)
    balance  = total - paid

    lbl_s = _s("TL", fontSize=9, fontName="Helvetica-Bold",
                textColor=C_MUTED, alignment=TA_RIGHT)
    amt_s = _s("TA", fontSize=9, textColor=C_DARK, alignment=TA_RIGHT)
    bold_s = _s("TB", fontSize=10, fontName="Helvetica-Bold",
                 textColor=C_DARK, alignment=TA_RIGHT)
    due_s  = _s("TD", fontSize=11, fontName="Helvetica-Bold",
                 textColor=C_RED, alignment=TA_RIGHT)

    TOTAL_W = [CONTENT_W - 7*cm, 3.5*cm, 3.5*cm]
    totals_data = [
        ["", Paragraph("Subtotal:",    lbl_s), Paragraph(f"PKR {total + discount:,.2f}", amt_s)],
        ["", Paragraph("Discount:",    lbl_s), Paragraph(f"- PKR {discount:,.2f}",       amt_s)],
        ["", Paragraph("Net Total:",   lbl_s), Paragraph(f"PKR {total:,.2f}",            bold_s)],
        ["", Paragraph("Paid Amount:", lbl_s), Paragraph(f"PKR {paid:,.2f}",             amt_s)],
        ["", Paragraph("Balance Due:", lbl_s), Paragraph(f"PKR {balance:,.2f}",          due_s)],
    ]
    totals_table = Table(totals_data, colWidths=TOTAL_W)
    totals_table.setStyle(TableStyle([
        ("LEFTPADDING",  (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING",   (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 4),
        ("LINEABOVE",    (1, 2), (2, 2), 1,   C_DARK),
        ("LINEABOVE",    (1, 4), (2, 4), 0.5, C_BORDER),
        ("BACKGROUND",   (1, 4), (2, 4), colors.HexColor("#fff5f5")),
        ("VALIGN",       (0, 0), (-1, -1), "MIDDLE"),
    ]))
    elements.append(totals_table)

    # ── FOOTER ────────────────────────────────────────────────────────────────
    elements.append(Spacer(1, 16))
    elements.append(HRFlowable(width="100%", thickness=0.5, color=C_BORDER))
    elements.append(Spacer(1, 6))
    elements.append(Paragraph(
        "Thank you for your business!",
        _s("F1", fontSize=9, fontName="Helvetica-Bold", textColor=C_DARK)
    ))
    elements.append(Paragraph(
        f"Generated by {company.get('name', 'ChemERP')} — All figures in PKR",
        _s("F2", fontSize=7, textColor=C_MUTED)
    ))

    doc.build(elements, onFirstPage=draw_watermark, onLaterPages=draw_watermark)
    return filename
