import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiPlus, FiTrash2, FiSearch, FiLoader, FiX, FiCheck, FiDownload } from 'react-icons/fi'
import { Modal } from './PartyPage'
import { purchasesApi, suppliersApi, chemicalsApi, exportApi } from '../api'
import { fmt, PAYMENT_STATUS_COLORS } from '../utils'
import toast from 'react-hot-toast'

export default function Purchases() {
  const [purchases, setPurchases] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)

  const [suppliers, setSuppliers] = useState([])
  const [chemicals, setChemicals] = useState([])

  const [form, setForm] = useState({ supplier_id: '', date: new Date().toISOString().split('T')[0], invoice_number: '', paid_amount: 0, notes: '', items: [] })
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await purchasesApi.list()
      setPurchases(res.data)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load purchases')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const downloadPdf = async () => {
    try {
      const from = new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0]
      const to = new Date().toISOString().split('T')[0]
      const res = await exportApi.purchases(from, to)
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'purchases_report.pdf')
      document.body.appendChild(link)
      link.click()
      toast.success('PDF Downloaded')
    } catch {
      toast.error('Failed to download PDF')
    }
  }

  const openAdd = async () => {
    setModal(true)
    const [sup, chems] = await Promise.all([suppliersApi.list(), chemicalsApi.list()])
    setSuppliers(sup.data)
    setChemicals(chems.data)
    setForm({ supplier_id: sup.data[0]?.id || '', date: new Date().toISOString().split('T')[0], invoice_number: '', paid_amount: 0, notes: '', items: [] })
  }

  const addItem = () => setForm(prev => ({
    ...prev,
    items: [...prev.items, { chemical_id: chemicals[0]?.id || '', quantity: 1, unit_price: 0 }]
  }))

  const updateItem = (index, field, value) => {
    setForm(prev => {
      const newItems = [...prev.items]
      newItems[index] = { ...newItems[index], [field]: value }
      return { ...prev, items: newItems }
    })
  }

  const removeItem = (index) => setForm(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }))

  const handleSave = async (e) => {
    e.preventDefault()
    if (form.items.length === 0) return toast.error('Add at least one item')
    setSaving(true)
    try {
      await purchasesApi.create(form)
      toast.success('Purchase added successfully!')
      setModal(false)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to create purchase')
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete this purchase? This will decrease stock and remove ledger entries.')) return
    try {
      await purchasesApi.delete(id)
      toast.success('Deleted')
      load()
    } catch {
      toast.error('Failed to delete purchase')
    }
  }

  const markPaid = async (id, total) => {
    try {
      await purchasesApi.updatePayment(id, { payment_status: 'PAID', paid_amount: total })
      toast.success('Marked as paid')
      load()
    } catch {
      toast.error('Failed to update payment status')
    }
  }

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div><h1 className="page-title">Purchases</h1><p className="page-subtitle">Manage purchase orders and supplier invoices</p></div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={downloadPdf}><FiDownload size={16} /> Download PDF</button>
          <button className="btn-primary" onClick={openAdd}><FiPlus size={16} /> New Purchase</button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead><tr><th>Date / Invoice</th><th>Supplier</th><th>Amount</th><th>Status</th><th>Notes</th><th>Actions</th></tr></thead>
            <tbody>
              {purchases.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-gray-400">No purchases found.</td></tr>}
              {purchases.map(p => (
                <tr key={p.id}>
                  <td>
                    <div className="font-medium text-gray-900 dark:text-white">{fmt.date(p.date)}</div>
                    <div className="text-xs text-gray-400">{p.invoice_number || `PO-${p.id}`}</div>
                  </td>
                  <td>{p.supplier_name}</td>
                  <td>
                    <div className="font-bold">{fmt.currency(p.total_amount)}</div>
                    {p.paid_amount > 0 && <div className="text-xs text-emerald-600">Paid: {fmt.currency(p.paid_amount)}</div>}
                  </td>
                  <td><span className={`badge ${PAYMENT_STATUS_COLORS[p.payment_status]}`}>{p.payment_status}</span></td>
                  <td className="max-w-[150px] truncate text-xs">{p.notes || '—'}</td>
                  <td>
                    <div className="flex gap-2">
                      {p.payment_status !== 'PAID' && <button onClick={() => markPaid(p.id, p.total_amount)} title="Mark Paid" className="text-emerald-500 hover:text-emerald-700"><FiCheck size={16} /></button>}
                      <button onClick={() => handleDelete(p.id)} className="text-red-400 hover:text-red-600"><FiTrash2 size={15} /></button>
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
          <Modal title="New Purchase" onClose={() => setModal(false)}>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Supplier *</label>
                  <select required className="input" value={form.supplier_id} onChange={e => setForm({...form, supplier_id: e.target.value})}>
                    <option value="">Select Supplier</option>
                    {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="label">Date *</label><input type="date" required className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})} /></div>
                <div><label className="label">Invoice #</label><input className="input" value={form.invoice_number} onChange={e => setForm({...form, invoice_number: e.target.value})} /></div>
                <div><label className="label">Amount Paid initially</label><input type="number" step="0.01" className="input" value={form.paid_amount} onChange={e => setForm({...form, paid_amount: e.target.value})} /></div>
                <div className="col-span-2"><label className="label">Notes</label><input className="input" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} /></div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <label className="label mb-0">Line Items *</label>
                  <button type="button" onClick={addItem} className="text-xs text-brand-600 hover:text-brand-700 font-semibold">+ Add Item</button>
                </div>
                {form.items.length > 0 && (
                  <div className="flex gap-2 items-center mb-1 px-0.5">
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider flex-1">Chemical</span>
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-20 text-center">Qty</span>
                    <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider w-24 text-center">Price/Unit</span>
                    <span className="w-5" />
                  </div>
                )}
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {form.items.map((it, idx) => (
                    <div key={idx} className="flex gap-2 items-center">
                      <select required className="input py-1.5 text-xs flex-1" value={it.chemical_id} onChange={e => updateItem(idx, 'chemical_id', e.target.value)}>
                        {chemicals.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                      <input required type="number" step="0.01" className="input py-1.5 text-xs w-20 text-center" value={it.quantity} onChange={e => updateItem(idx, 'quantity', e.target.value)} />
                      <input required type="number" step="0.01" className="input py-1.5 text-xs w-24 text-center" value={it.unit_price} onChange={e => updateItem(idx, 'unit_price', e.target.value)} />
                      <button type="button" onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600 flex-shrink-0"><FiTrash2 size={14} /></button>
                    </div>
                  ))}
                  {form.items.length === 0 && <p className="text-xs text-gray-400 py-3 text-center border border-dashed border-gray-200 dark:border-gray-700 rounded-lg">No items added yet. Click "+ Add Item" to begin.</p>}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => setModal(false)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
                  {saving ? <FiLoader className="animate-spin" size={16} /> : 'Save Purchase'}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
