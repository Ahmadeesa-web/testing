import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { financeApi, exportApi } from '../api'
import { fmt } from '../utils'
import { FiPlus, FiTrash2, FiSearch, FiLoader, FiDownload } from 'react-icons/fi'
import toast from 'react-hot-toast'
import { Modal } from './PartyPage'

export default function Expenses() {
  const [expenses, setExpenses] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [catModal, setCatModal] = useState(false)
  const [newCat, setNewCat] = useState('')
  
  const [filterType, setFilterType] = useState('')
  const [form, setForm] = useState({ name: '', amount: '', date: new Date().toISOString().split('T')[0], expense_type: 'OPERATIONAL', category_id: '', notes: '' })
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [expRes, catRes] = await Promise.all([
        financeApi.listExpenses({ expense_type: filterType || undefined }),
        financeApi.listCategories()
      ])
      setExpenses(expRes.data)
      setCategories(catRes.data)
    } catch (err) {
      console.error(err)
      toast.error('Failed to load expenses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [filterType])

  const downloadPdf = async () => {
    try {
      const res = await exportApi.expenses({ expense_type: filterType || undefined })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'expenses_report.pdf')
      document.body.appendChild(link)
      link.click()
      toast.success('PDF Downloaded')
    } catch {
      toast.error('Failed to download PDF')
    }
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await financeApi.createExpense({ ...form, category_id: form.category_id || null })
      toast.success("Expense recorded!")
      setModal(false)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save expense')
    } finally { setSaving(false) }
  }

  const handleDelete = async (id) => {
    if (!confirm('Delete expense?')) return
    try {
      await financeApi.deleteExpense(id)
      toast.success('Deleted')
      load()
    } catch {
      toast.error('Failed to delete expense')
    }
  }

  const handleAddCat = async (e) => {
    e.preventDefault()
    try {
      await financeApi.createCategory({ name: newCat })
      toast.success('Category added')
      setCatModal(false)
      setNewCat('')
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to add category')
    }
  }

  const handleDeleteCat = async (id) => {
    if (!confirm('Delete category? Expenses in this category will become uncategorized.')) return
    try {
      await financeApi.deleteCategory(id)
      toast.success('Category deleted')
      load()
    } catch {
      toast.error('Failed to delete category')
    }
  }

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div><h1 className="page-title">Expenses</h1><p className="page-subtitle">Track operational and capital expenditure</p></div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={downloadPdf}><FiDownload size={16} /> Download PDF</button>
          <button className="btn-secondary" onClick={() => setCatModal(true)}>Manage Categories</button>
          <button className="btn-primary" onClick={() => { setForm({ name: '', amount: '', date: new Date().toISOString().split('T')[0], expense_type: 'OPERATIONAL', category_id: '', notes: '' }); setModal(true) }}><FiPlus size={16} /> Add Expense</button>
        </div>
      </div>

      <div className="flex gap-4 items-center">
        <select className="input max-w-[200px]" value={filterType} onChange={e => setFilterType(e.target.value)}>
          <option value="">All Types</option>
          <option value="OPERATIONAL">Operational Only</option>
          <option value="ASSET">Asset (Capital) Only</option>
        </select>
        <p className="text-xs text-gray-500">Note: Operational expenses reduce net profit. Asset expenses do not.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead><tr><th>Date</th><th>Expense</th><th>Category</th><th>Type</th><th>Amount</th><th>Actions</th></tr></thead>
            <tbody>
              {expenses.length === 0 && <tr><td colSpan={6} className="text-center py-10 text-gray-400">No expenses recorded.</td></tr>}
              {expenses.map(e => (
                <tr key={e.id}>
                  <td>{fmt.date(e.date)}</td>
                  <td>
                    <div className="font-medium text-gray-900 dark:text-white">{e.name}</div>
                    <div className="text-xs text-gray-400 max-w-[200px] truncate">{e.notes}</div>
                  </td>
                  <td><span className="badge bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">{e.category_name || 'Uncategorized'}</span></td>
                  <td><span className={e.expense_type === 'OPERATIONAL' ? 'badge badge-blue' : 'badge badge-purple'}>{e.expense_type}</span></td>
                  <td className="font-bold text-red-500">{fmt.currency(e.amount)}</td>
                  <td>
                    <button onClick={() => handleDelete(e.id)} className="text-red-400 hover:text-red-600"><FiTrash2 size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {modal && (
          <Modal title="Record Expense" onClose={() => setModal(false)}>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><label className="label">Expense Name *</label><input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} /></div>
                <div><label className="label">Amount *</label><input required type="number" step="0.01" className="input" value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} /></div>
                <div><label className="label">Date *</label><input required type="date" className="input" value={form.date} onChange={e => setForm({...form, date: e.target.value})} /></div>
                <div>
                  <label className="label">Type *</label>
                  <select required className="input" value={form.expense_type} onChange={e => setForm({...form, expense_type: e.target.value})}>
                    <option value="OPERATIONAL">Operational (Affects P&L)</option>
                    <option value="ASSET">Asset / Equipment (No P&L impact)</option>
                  </select>
                </div>
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.category_id} onChange={e => setForm({...form, category_id: e.target.value})}>
                    <option value="">None</option>
                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="col-span-2"><label className="label">Notes</label><textarea className="input" rows={2} value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} /></div>
              </div>
              <div className="flex gap-3 mt-4">
                <button type="button" className="btn-secondary flex-1" onClick={() => setModal(false)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">{saving ? <FiLoader className="animate-spin" size={16} /> : 'Save Expense'}</button>
              </div>
            </form>
          </Modal>
        )}
        
        {catModal && (
          <Modal title="Manage Categories" onClose={() => setCatModal(false)}>
             <div className="space-y-6">
               <form onSubmit={handleAddCat} className="flex gap-2">
                  <input required className="input flex-1" placeholder="New category name" value={newCat} onChange={e => setNewCat(e.target.value)} />
                  <button type="submit" className="btn-primary">Add</button>
               </form>
               
               <div className="border-t pt-4">
                 <p className="text-sm font-semibold mb-3">Existing Categories</p>
                 <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                    {categories.map(c => (
                      <div key={c.id} className="flex items-center justify-between p-2 rounded-lg bg-gray-50 dark:bg-gray-800">
                        <span className="text-sm">{c.name}</span>
                        <button onClick={() => handleDeleteCat(c.id)} className="text-red-400 hover:text-red-600"><FiTrash2 size={14} /></button>
                      </div>
                    ))}
                    {categories.length === 0 && <p className="text-xs text-center text-gray-400">No categories added.</p>}
                 </div>
               </div>
               
               <button type="button" className="btn-secondary w-full" onClick={() => setCatModal(false)}>Close</button>
             </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
