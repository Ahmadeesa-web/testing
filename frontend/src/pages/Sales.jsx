import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiPlus, FiTrash2, FiLoader, FiCheck, FiDownload, FiPrinter } from 'react-icons/fi'
import { Modal } from './PartyPage'
import { salesApi, customersApi, chemicalsApi, exportApi } from '../api'
import { fmt, PAYMENT_STATUS_COLORS, downloadBlob } from '../utils'
import toast from 'react-hot-toast'

export default function Sales() {
  const [sales, setSales] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)

  const [customers, setCustomers] = useState([])
  const [chemicals, setChemicals] = useState([])

  const [form, setForm] = useState({ customer_id: '', date: new Date().toISOString().split('T')[0], discount_amount: 0, paid_amount: 0, notes: '', items: [] })
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await salesApi.list()
      setSales(res.data)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load sales')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const downloadSalesReport = async () => {
    try {
      const from = new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0]
      const to = new Date().toISOString().split('T')[0]
      const res = await exportApi.sales(from, to)
      downloadBlob(res.data, 'sales_report.pdf')
      toast.success('Sales Report Downloaded')
    } catch {
      toast.error('Failed to download report')
    }
  }

  const openAdd = async () => {
    setModal(true)
    const [custs, chems] = await Promise.all([customersApi.list(), chemicalsApi.list()])
    setCustomers(custs.data)
    setChemicals(chems.data)
    setForm({ customer_id: custs.data[0]?.id || '', date: new Date().toISOString().split('T')[0], discount_amount: 0, paid_amount: 0, notes: '', items: [] })
  }

  const addItem = () => setForm(prev => ({
    ...prev,
    items: [...prev.items, { chemical_id: chemicals[0]?.id || '', quantity: 1, unit_price: chemicals[0]?.selling_price || 0, discount: 0 }]
  }))

  // Single atomic update — avoids stale closure bug from calling setForm twice
  const updateItem = (index, field, value) => {
    setForm(prev => {
      const newItems = [...prev.items]
      newItems[index] = { ...newItems[index], [field]: value }
      return { ...prev, items: newItems }
    })
  }

  // Update chemical AND auto-fill price in one atomic setState
  const changeChemical = (idx, chemId) => {
    const chem = chemicals.find(x => x.id === chemId)
    setForm(prev => {
      const newItems = [...prev.items]
      newItems[idx] = { ...newItems[idx], chemical_id: chemId, unit_price: chem ? chem.selling_price : newItems[idx].unit_price }
      return { ...prev, items: newItems }
    })
  }

  const removeItem = (index) => setForm(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }))

  const handleSave = async (e) => {
    e.preventDefault()
    if (form.items.length === 0) return toast.error('Add at least one item')
    setSaving(true)
    try {
      const res = await salesApi.create(form)
      const newSale = res.data
      toast.success('Sale created successfully!')
      setModal(false)
      load()
      const shouldPrint = window.confirm(`Invoice ${newSale.invoice_number} created!\n\nDo you want to print/download the bill for the customer?`)
      if (shouldPrint) {
        await downloadInvoice(newSale.id, newSale.invoice_number)
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create sale')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this invoice? This will restore stock and remove ledger entries.')) return
    try {
      await salesApi.delete(id)
      toast.success('Deleted')
      load()
    } catch {
      toast.error('Failed to delete sale')
    }
  }

  const markPaid = async (id, total) => {
    try {
      await salesApi.updatePayment(id, { payment_status: 'PAID', paid_amount: total })
      toast.success('Marked as paid')
      load()
    } catch {
      toast.error('Failed to update payment status')
    }
  }

  const downloadInvoice = async (id, invNum) => {
    try {
      toast.loading('Generating PDF...', { id: 'pdf' })
      const res = await salesApi.downloadInvoice(id)
      downloadBlob(res.data, `${invNum}.pdf`)
      toast.success('Downloaded', { id: 'pdf' })
    } catch {
      toast.error('Failed to generate PDF', { id: 'pdf' })
    }
  }

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div><h1 className="page-title">Sales</h1><p className="page-subtitle">Manage customer invoices and point of sales</p></div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={downloadSalesReport}><FiDownload size={16} /> Download PDF</button>
          <button className="btn-primary" onClick={openAdd}><FiPlus size={16} /> New Sale</button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead><tr><th>Date / Invoice</th><th>Customer</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {sales.length === 0 && <tr><td colSpan={5} className="text-center py-10 text-gray-400">No sales found.</td></tr>}
              {sales.map(s => (
                <tr key={s.id}>
                  <td>
                    <div className="font-medium text-gray-900 dark:text-white">{fmt.date(s.date)}</div>
                    <div className="text-xs text-brand-600 font-mono">{s.invoice_number}</div>
                  </td>
                  <td>{s.customer_name}</td>
                  <td>
                    <div className="font-bold">{fmt.currency(s.total_amount)}</div>
                    {s.paid_amount > 0 && <div className="text-xs text-emerald-600">Paid: {fmt.currency(s.paid_amount)}</div>}
                  </td>
                  <td><span className={`badge ${PAYMENT_STATUS_COLORS[s.payment_status]}`}>{s.payment_status}</span></td>
                  <td>
                    <div className="flex gap-2">
                      <button onClick={() => downloadInvoice(s.id, s.invoice_number)} title="Print / Download Bill" className="flex items-center gap-1 text-blue-500 hover:text-blue-700 text-xs font-medium">
                        <FiPrinter size={14} /> Bill
                      </button>
                      {s.payment_status !== 'PAID' && <button onClick={() => markPaid(s.id, s.total_amount)} title="Mark Paid" className="text-emerald-500 hover:text-emerald-700"><FiCheck size={16} /></button>}
                      <button onClick={() => handleDelete(s.id)} className="text-red-400 hover:text-red-600"><FiTrash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {modal && (
          <Modal title="Create Sale / Invoice" onClose={() => setModal(false)}>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="label">Customer *</label>
                  <select required className="input" value={form.customer_id} onChange={e => setForm({...form, customer_id: e.target.value})}>
                    <option value="">Select Customer</option>
                    {customers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="label">Date *</label><input type="date" required className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})} /></div>
                <div><label className="label">Global Discount</label><input type="number" step="0.01" className="input" value={form.discount_amount} onChange={e => setForm({...form, discount_amount: e.target.value})} /></div>
                <div><label className="label">Amount Paid initially</label><input type="number" step="0.01" className="input" value={form.paid_amount} onChange={e => setForm({...form, paid_amount: e.target.value})} /></div>
                <div><label className="label">Notes</label><input className="input" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} /></div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="label mb-0">Line Items *</label>
                  <button type="button" onClick={addItem} className="text-xs text-brand-600 hover:text-brand-700 font-semibold">+ Add Item</button>
                </div>
                {form.items.length > 0 && (
                  <div className="flex gap-2 items-center mb-1 px-0.5">
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex-1">Chemical (Stock)</span>
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-16 text-center">Qty</span>
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-20 text-center">Price/Unit</span>
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-16 text-center">Discount</span>
                    <span className="w-5" />
                  </div>
                )}
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {form.items.map((it, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <select required className="input py-1.5 text-xs flex-1" value={it.chemical_id}
                        onChange={e => changeChemical(idx, parseInt(e.target.value))}>
                        {chemicals.map(c => <option key={c.id} value={c.id}>{c.name} ({c.quantity}{c.unit})</option>)}
                      </select>
                      <input required type="number" step="0.01" className="input py-1.5 text-xs w-16 text-center" value={it.quantity} onChange={e => updateItem(idx, 'quantity', e.target.value)} />
                      <input required type="number" step="0.01" className="input py-1.5 text-xs w-20 text-center" value={it.unit_price} onChange={e => updateItem(idx, 'unit_price', e.target.value)} />
                      <input type="number" step="0.01" className="input py-1.5 text-xs w-16 text-center" value={it.discount} onChange={e => updateItem(idx, 'discount', e.target.value)} />
                      <button type="button" onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600 flex-shrink-0"><FiTrash2 size={14} /></button>
                    </div>
                  ))}
                  {form.items.length === 0 && <p className="text-xs text-gray-400 py-3 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">No items added yet. Click "+ Add Item" to begin.</p>}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => setModal(false)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
                  {saving ? <FiLoader className="animate-spin" size={16} /> : <><FiPrinter size={15} /> Generate &amp; Print Bill</>}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
