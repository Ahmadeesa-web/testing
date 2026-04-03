"""
Professional PDF report generator.
All tables are auto-sized, wrapped, and properly aligned.
"""
from io import BytesIO
from datetime import datetime
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm, mm
from reportlab.lib.enums import TA_LEFT, TA_RIGHT, TA_CENTER
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle,
    Paragraph, Spacer, HRFlowable, KeepTogether
)
from reportlab.platypus import Image as RLImage

from .pdf_brand import get_logo_path, get_company_info, draw_watermark

# ── Colour palette ─────────────────────────────────────────────────────────────
C_HEADER_BG   = colors.HexColor("#1e293b")   # dark navy header
C_HEADER_TEXT = colors.white
C_ROW_ODD     = colors.white
C_ROW_EVEN    = colors.HexColor("#f8fafc")   # very light grey
C_BORDER      = colors.HexColor("#e2e8f0")
C_TOTAL_BG    = colors.HexColor("#f1f5f9")
C_TOTAL_TEXT  = colors.HexColor("#0f172a")
C_ACCENT      = colors.HexColor("#3b82f6")   # blue accent
C_BODY_TEXT   = colors.HexColor("#374151")
C_MUTED       = colors.HexColor("#9ca3af")

# Columns whose names suggest numeric (right-align these)
NUMERIC_KEYWORDS = {"amount", "total", "price", "paid", "balance", "cost",
                    "selling", "pkr", "debit", "credit", "qty", "quantity",
                    "stock", "value"}


def _is_numeric_header(h: str) -> bool:
    h_lower = h.lower()
    return any(kw in h_lower for kw in NUMERIC_KEYWORDS)


def _make_styles():
    base = getSampleStyleSheet()
    cell = ParagraphStyle(
        "Cell", parent=base["Normal"],
        fontSize=8, leading=11,
        textColor=C_BODY_TEXT, wordWrap="CJK"
    )
    cell_r = ParagraphStyle(
        "CellR", parent=cell, alignment=TA_RIGHT
    )
    cell_bold = ParagraphStyle(
        "CellBold", parent=cell, fontName="Helvetica-Bold"
    )
    cell_bold_r = ParagraphStyle(
        "CellBoldR", parent=cell_bold, alignment=TA_RIGHT
    )
    hdr = ParagraphStyle(
        "Hdr", parent=base["Normal"],
        fontSize=8, leading=11, fontName="Helvetica-Bold",
        textColor=C_HEADER_TEXT, wordWrap="CJK"
    )
    hdr_r = ParagraphStyle(
        "HdrR", parent=hdr, alignment=TA_RIGHT
    )
    return {"cell": cell, "cell_r": cell_r,
            "cell_bold": cell_bold, "cell_bold_r": cell_bold_r,
            "hdr": hdr, "hdr_r": hdr_r}


def _wrap_row(row, is_header, numeric_flags, styles):
    """Wrap each cell value in a Paragraph for proper text wrapping."""
    result = []
    for i, val in enumerate(row):
        text = str(val) if val is not None else ""
        is_num = numeric_flags[i] if i < len(numeric_flags) else False
        if is_header:
            s = styles["hdr_r"] if is_num else styles["hdr"]
        else:
            s = styles["cell_r"] if is_num else styles["cell"]
        result.append(Paragraph(text, s))
    return result


def _calc_col_widths(headers, data, available_w, numeric_flags):
    """
    Smart column width allocation:
    - Numeric columns get a fixed moderate width.
    - Text columns share the remaining space proportionally
      based on their average content length.
    """
    n = len(headers)
    NUMERIC_W = 2.6 * cm
    MIN_W     = 1.6 * cm

    numeric_total = sum(NUMERIC_W for f in numeric_flags if f)
    text_cols     = [i for i, f in enumerate(numeric_flags) if not f]
    text_available = max(available_w - numeric_total, len(text_cols) * MIN_W)

    # Estimate average char length per text column
    lengths = []
    for i in text_cols:
        sample = [str(row[i]) for row in data[:30] if i < len(row)]
        avg = max(len(headers[i]), (sum(len(s) for s in sample) / max(len(sample), 1)))
        lengths.append(max(avg, 6))

    total_len = sum(lengths) or 1
    text_widths = [max((l / total_len) * text_available, MIN_W) for l in lengths]

    widths = []
    ti = 0
    for i, f in enumerate(numeric_flags):
        if f:
            widths.append(NUMERIC_W)
        else:
            widths.append(text_widths[ti])
            ti += 1
    return widths


def generate_pdf_report(title, headers, data, filename, orientation="portrait"):
    buffer = BytesIO()
    pagesize = landscape(A4) if orientation == "landscape" else A4
    W, H = pagesize

    MARGIN = 1.8 * cm
    doc = SimpleDocTemplate(
        buffer, pagesize=pagesize,
        rightMargin=MARGIN, leftMargin=MARGIN,
        topMargin=MARGIN + 0.5*cm, bottomMargin=MARGIN
    )

    company  = get_company_info()
    logo_path = get_logo_path()
    styles   = getSampleStyleSheet()
    st       = _make_styles()

    elements = []
    available_w = W - 2 * MARGIN

    # ── Branding header ──────────────────────────────────────────────────────
    if logo_path:
        elements.append(RLImage(logo_path, width=4.5*cm, height=1.8*cm, kind="proportional"))
        elements.append(Spacer(1, 4))
    else:
        elements.append(Paragraph(
            company.get("name", "CHEM ERP"),
            ParagraphStyle("CoName", parent=styles["Normal"],
                           fontSize=18, fontName="Helvetica-Bold",
                           textColor=C_HEADER_BG, alignment=TA_CENTER, spaceAfter=2)
        ))

    tagline = company.get("tagline", "")
    if tagline:
        elements.append(Paragraph(tagline, ParagraphStyle(
            "Tag", parent=styles["Normal"],
            fontSize=8, textColor=C_MUTED, alignment=TA_CENTER, spaceAfter=8
        )))

    elements.append(HRFlowable(width="100%", thickness=1.5, color=C_ACCENT, spaceAfter=6))

    # ── Report title ─────────────────────────────────────────────────────────
    elements.append(Paragraph(title, ParagraphStyle(
        "Title2", parent=styles["Normal"],
        fontSize=14, fontName="Helvetica-Bold",
        textColor=C_HEADER_BG, spaceAfter=3
    )))
    elements.append(Paragraph(
        f"Generated: {datetime.now().strftime('%d %b %Y, %I:%M %p')}",
        ParagraphStyle("GenDate", parent=styles["Normal"],
                       fontSize=7, textColor=C_MUTED, spaceAfter=10)
    ))

    # ── Table ────────────────────────────────────────────────────────────────
    if not data:
        elements.append(Paragraph("No data available for this report.", ParagraphStyle(
            "Empty", parent=styles["Normal"], fontSize=9, textColor=C_MUTED, spaceAfter=20
        )))
    else:
        numeric_flags = [_is_numeric_header(h) for h in headers]
        col_widths    = _calc_col_widths(headers, data, available_w, numeric_flags)

        # Build wrapped rows
        hdr_row  = [_wrap_row(headers, True,  numeric_flags, st)]
        data_rows = [_wrap_row(row, False, numeric_flags, st) for row in data]
        table_data = hdr_row + data_rows

        table = Table(table_data, colWidths=col_widths, repeatRows=1)

        # Row background alternation
        n_rows = len(table_data)
        row_bgs = [
            ("BACKGROUND", (0, i), (-1, i), C_ROW_ODD if i % 2 == 1 else C_ROW_EVEN)
            for i in range(1, n_rows)
        ]

        table.setStyle(TableStyle([
            # Header
            ("BACKGROUND",  (0, 0), (-1, 0), C_HEADER_BG),
            ("TOPPADDING",  (0, 0), (-1, 0), 8),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 8),
            ("LEFTPADDING",  (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING",   (0, 1), (-1, -1), 5),
            ("BOTTOMPADDING",(0, 1), (-1, -1), 5),
            # Borders
            ("LINEBELOW",   (0, 0), (-1, 0),  0.5, C_ACCENT),
            ("LINEBELOW",   (0, 1), (-1, -1), 0.3, C_BORDER),
            ("BOX",         (0, 0), (-1, -1), 0.5, C_BORDER),
            ("VALIGN",      (0, 0), (-1, -1), "TOP"),
        ] + row_bgs))

        elements.append(table)

    # ── Footer ───────────────────────────────────────────────────────────────
    elements.append(Spacer(1, 10))
    elements.append(HRFlowable(width="100%", thickness=0.5, color=C_BORDER))
    elements.append(Spacer(1, 4))
    elements.append(Paragraph(
        f"{company.get('name', 'ChemERP')} — Confidential Report",
        ParagraphStyle("Foot", parent=styles["Normal"],
                       fontSize=7, textColor=C_MUTED, alignment=TA_CENTER)
    ))

    doc.build(elements, onFirstPage=draw_watermark, onLaterPages=draw_watermark)
    pdf_value = buffer.getvalue()
    buffer.close()
    return pdf_value
