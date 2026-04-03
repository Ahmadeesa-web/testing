from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session
from datetime import date
from ..database import get_db
from ..models import Chemical, Sale, Purchase, Expense, LedgerEntry
from ..utils.auth import get_current_user
from ..utils.pdf_gen import generate_pdf_report
# from .finance import get_balance_sheet, profit_loss_report, get_owners_equity, supplier_ledger, customer_ledger
from ..models import Supplier, Customer

router = APIRouter(prefix="/api/export", tags=["Export"])

@router.get("/inventory")
def export_inventory(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    chemicals = db.query(Chemical).all()
    headers = ["Name", "Batch", "Stock", "Unit", "Cost Price", "Selling Price", "Expiry"]
    data = [[c.name, c.batch_number or "-", c.quantity, c.unit, c.cost_price, c.selling_price, str(c.expiry_date or "-")] for c in chemicals]
    
    pdf = generate_pdf_report("Inventory Report", headers, data, "inventory_report.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=inventory_report.pdf"})

@router.get("/sales")
def export_sales(from_date: date = Query(None), to_date: date = Query(None), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    q = db.query(Sale)
    if from_date: q = q.filter(Sale.date >= from_date)
    if to_date: q = q.filter(Sale.date <= to_date)
    sales = q.all()
    
    headers = ["Invoice", "Date", "Customer", "Total", "Paid", "Status"]
    data = [[s.invoice_number, str(s.date), s.customer.name, s.total_amount, s.paid_amount, s.payment_status] for s in sales]
    
    pdf = generate_pdf_report("Sales Report", headers, data, "sales_report.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=sales_report.pdf"})

@router.get("/purchases")
def export_purchases(from_date: date = Query(None), to_date: date = Query(None), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    q = db.query(Purchase)
    if from_date: q = q.filter(Purchase.date >= from_date)
    if to_date: q = q.filter(Purchase.date <= to_date)
    purchases = q.all()
    
    headers = ["Invoice", "Date", "Supplier", "Total", "Paid", "Status"]
    data = [[p.invoice_number or "-", str(p.date), p.supplier.name, p.total_amount, p.paid_amount, p.payment_status] for p in purchases]
    
    pdf = generate_pdf_report("Purchases Report", headers, data, "purchases_report.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=purchases_report.pdf"})

@router.get("/expenses")
def export_expenses(from_date: date = Query(None), to_date: date = Query(None), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    q = db.query(Expense)
    if from_date: q = q.filter(Expense.date >= from_date)
    if to_date: q = q.filter(Expense.date <= to_date)
    expenses = q.all()
    
    headers = ["Date", "Name", "Category", "Amount", "Type"]
    data = [[str(e.date), e.name, e.category.name if e.category else "-", e.amount, e.expense_type] for e in expenses]
    
    pdf = generate_pdf_report("Expenses Report", headers, data, "expenses_report.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=expenses_report.pdf"})

@router.get("/income-statement")
def export_income_statement(from_date: date = Query(...), to_date: date = Query(...), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    from .finance import profit_loss_report
    pl = profit_loss_report(from_date=from_date, to_date=to_date, db=db, _=current_user)
    headers = ["Metric", "Amount (PKR)"]
    data = [
        ["Total Revenue", pl["total_revenue"]],
        ["COGS", pl["total_cogs"]],
        ["Gross Profit", pl["gross_profit"]],
        ["Operational Expenses", pl["total_operational_expenses"]],
        ["Net Profit", pl["net_profit"]],
        ["Asset Expenses", pl["total_asset_expenses"]],
    ]
    pdf = generate_pdf_report(f"Income Statement ({from_date} to {to_date})", headers, data, "income_statement.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=income_statement_{from_date}.pdf"})

@router.get("/balance-sheet")
def export_balance_sheet(as_of: date = Query(None), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    from .finance import get_balance_sheet
    bs = get_balance_sheet(as_of=as_of, db=db, _=current_user)
    headers = ["Account", "Amount (PKR)"]
    data = [
        ["--- ASSETS ---", ""],
        ["Cash Balance", bs["cash_balance"]],
        ["Inventory Value", bs["inventory_value"]],
        ["Accounts Receivable", bs["accounts_receivable"]],
        ["Other Assets", bs["other_assets"]],
        ["TOTAL ASSETS", bs["total_assets"]],
        ["", ""],
        ["--- LIABILITIES ---", ""],
        ["Accounts Payable", bs["accounts_payable"]],
        ["Other Liabilities", bs["other_liabilities"]],
        ["TOTAL LIABILITIES", bs["total_liabilities"]],
        ["", ""],
        ["--- EQUITY ---", ""],
        ["Owner Equity", bs["owner_equity"]],
        ["TOTAL LIABILITIES & EQUITY", bs["total_liabilities"] + bs["owner_equity"]],
    ]
    pdf = generate_pdf_report(f"Balance Sheet (as of {bs['date']})", headers, data, "balance_sheet.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=balance_sheet_{bs['date']}.pdf"})

@router.get("/ledger/{entity_type}/{entity_id}")
def export_ledger(
    entity_type: str,
    entity_id: int,
    from_date: date = Query(None),
    to_date: date = Query(None),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user)
):
    from fastapi import HTTPException
    from .finance import supplier_ledger, customer_ledger
    if entity_type == "supplier":
        entity = db.query(Supplier).filter(Supplier.id == entity_id).first()
        if not entity:
            raise HTTPException(status_code=404, detail="Supplier not found")
        entries = supplier_ledger(entity_id, from_date, to_date, db, current_user)
        title = f"Supplier Ledger: {entity.name}"
    else:
        entity = db.query(Customer).filter(Customer.id == entity_id).first()
        if not entity:
            raise HTTPException(status_code=404, detail="Customer not found")
        entries = customer_ledger(entity_id, from_date, to_date, db, current_user)
        title = f"Customer Ledger: {entity.name}"

    # entries are dicts returned by _enrich_entries
    headers = ["Date", "Description", "Products", "Qty", "Price/Unit", "Debit (PKR)", "Credit (PKR)", "Balance (PKR)"]
    data = []
    
    for e in entries:
        # entry_type may be an enum or string
        et = e["entry_type"]
        et_str = et.value if hasattr(et, "value") else str(et)

        debit  = f"{e['amount']:,.2f}" if et_str == "DEBIT"  else ""
        credit = f"{e['amount']:,.2f}" if et_str == "CREDIT" else ""

        items = e.get("items") or []
        products   = " / ".join(item["name"] for item in items) if items else "-"
        quantities = " / ".join(f"{item['quantity']} {item.get('unit','')}" for item in items) if items else "-"
        prices     = " / ".join(f"{item.get('unit_price', 0):,.2f}" for item in items) if items else "-"

        # Add DR/CR to balance
        bal_val = e['balance_after']
        if entity_type == "customer":
            bal_suffix = " Dr" if bal_val >= 0 else " Cr"
        else:
            bal_suffix = " Cr" if bal_val >= 0 else " Dr"
            
        balance_str = f"{abs(bal_val):,.2f}{bal_suffix}"

        data.append([
            str(e["date"]),
            e["description"],
            products,
            quantities,
            prices,
            debit,
            credit,
            balance_str,
        ])

    date_str = f" from {from_date}" if from_date else ""
    date_str += f" to {to_date}" if to_date else ""

    pdf = generate_pdf_report(title + date_str, headers, data, "ledger_report.pdf", orientation="landscape")
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=ledger_{entity_type}_{entity_id}.pdf"}
    )

@router.get("/owners-equity")
def export_owners_equity(from_date: date = Query(...), to_date: date = Query(...), db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    from .finance import get_owners_equity
    oe = get_owners_equity(from_date=from_date, to_date=to_date, db=db, _=current_user)
    headers = ["Item", "Amount (PKR)"]
    data = [
        ["Beginning Equity", oe["beginning_equity"]],
        ["Add: Net Income", oe["net_income"]],
        ["Add: New Investments", oe["investments"]],
        ["Less: Withdrawals", oe["withdrawals"]],
        ["ENDING EQUITY", oe["ending_equity"]],
    ]
    pdf = generate_pdf_report(f"Statement of Owner's Equity ({from_date} to {to_date})", headers, data, "owners_equity.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=owners_equity_{from_date}.pdf"})

@router.get("/equity-transactions")
def export_equity_transactions(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    from ..models.finance import EquityTransaction
    txs = db.query(EquityTransaction).order_by(EquityTransaction.date.desc()).all()
    headers = ["Date", "Type", "Amount", "Description"]
    data = [[str(t.date), t.transaction_type, t.amount, t.description or "-"] for t in txs]
    
    pdf = generate_pdf_report("Equity Transactions History", headers, data, "equity_history.pdf")
    return Response(content=pdf, media_type="application/pdf", headers={"Content-Disposition": "attachment; filename=equity_history.pdf"})


