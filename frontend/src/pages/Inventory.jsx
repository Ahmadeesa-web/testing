import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiAlertTriangle, FiLoader, FiX, FiDownload } from 'react-icons/fi'
import { chemicalsApi, exportApi } from '../api'
import { fmt, HAZARD_COLORS } from '../utils'
import toast from 'react-hot-toast'

const EMPTY = { name: '', batch_number: '', quantity: 0, unit: 'kg', cost_price: '', selling_price: '', storage_location: '', expiry_date: '', hazard_category: 'NONE', low_stock_threshold: 10, description: '' }

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-border dark:border-surface-border-dark">
          <h2 className="font-semibold text-gray-900 dark:text-white">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><FiX size={18} /></button>
        </div>
        <div className="p-6">{children}</div>
      </motion.div>
    </div>
  )
}

// Field wrapper — at module scope so React never recreates it on re-render (fixes focus loss bug)
function F({ label, children }) {
  return <div><label className="label">{label}</label>{children}</div>
}

export default function Inventory() {
  const [chemicals, setChemicals] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [modal, setModal] = useState(null) // null | 'add' | 'edit'
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await chemicalsApi.list({ search: search || undefined, low_stock_only: lowOnly || undefined })
      setChemicals(res.data)
    } catch (err) {
      console.error("Inventory load error:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [search, lowOnly])

  const downloadPdf = async () => {
    try {
      const res = await exportApi.inventory()
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', 'inventory_report.pdf')
      document.body.appendChild(link)
      link.click()
      toast.success('PDF Downloaded')
    } catch {
      toast.error('Failed to download PDF')
    }
  }

  const openAdd = () => { setForm(EMPTY); setModal('add') }
  const openEdit = (c) => { setForm({ ...c, expiry_date: c.expiry_date?.split('T')[0] || '' }); setModal('edit') }

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (modal === 'add') {
        await chemicalsApi.create(form); toast.success('Chemical added!')
      } else {
        await chemicalsApi.update(form.id, form); toast.success('Chemical updated!')
      }
      setModal(null); load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save chemical')
    } finally { setSaving(false) }
  }

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete "${name}"?`)) return
    try {
      await chemicalsApi.delete(id); toast.success('Deleted'); load()
    } catch {
      toast.error('Failed to delete chemical')
    }
  }


  return (
    <div className="space-y-5">
      <div className="page-header">
        <div>
          <h1 className="page-title">Inventory</h1>
          <p className="page-subtitle">Manage chemical stock, prices & hazard info</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={downloadPdf}><FiDownload size={16} /> Download PDF</button>
          <button className="btn-primary" onClick={openAdd}><FiPlus size={16} />Add Chemical</button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
          <input className="input pl-9 py-2" placeholder="Search chemicals..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400 cursor-pointer">
          <input type="checkbox" checked={lowOnly} onChange={e => setLowOnly(e.target.checked)} className="rounded" />
          Low Stock Only
        </label>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Chemical</th><th>Batch</th><th>Stock</th><th>Cost</th>
                <th>Selling</th><th>Hazard</th><th>Expiry</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {chemicals.length === 0 && (
                <tr><td colSpan={8} className="text-center py-10 text-gray-400">No chemicals found. Add your first chemical!</td></tr>
              )}
              {chemicals.map(c => (
                <tr key={c.id}>
                  <td>
                    <div className="font-medium text-gray-900 dark:text-white">{c.name}</div>
                    {c.storage_location && <div className="text-xs text-gray-400">{c.storage_location}</div>}
                    {c.quantity <= c.low_stock_threshold && <span className="badge badge-yellow mt-1"><FiAlertTriangle size={10} className="mr-1" />Low Stock</span>}
                  </td>
                  <td className="text-gray-500 font-mono text-xs">{c.batch_number || '—'}</td>
                  <td>
                    <span className={`font-semibold ${c.quantity <= c.low_stock_threshold ? 'text-amber-600' : 'text-gray-900 dark:text-white'}`}>
                      {fmt.number(c.quantity)} {c.unit}
                    </span>
                  </td>
                  <td>{fmt.currency(c.cost_price)}</td>
                  <td>{fmt.currency(c.selling_price)}</td>
                  <td><span className={HAZARD_COLORS[c.hazard_category]}>{c.hazard_category}</span></td>
                  <td className={c.expiry_date && new Date(c.expiry_date) < new Date(Date.now() + 30*86400000) ? 'text-red-500 font-medium' : ''}>
                    {fmt.date(c.expiry_date)}
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button onClick={() => openEdit(c)} className="text-brand-500 hover:text-brand-700 transition-colors"><FiEdit2 size={15} /></button>
                      <button onClick={() => handleDelete(c.id, c.name)} className="text-red-400 hover:text-red-600 transition-colors"><FiTrash2 size={15} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      <AnimatePresence>
        {modal && (
          <Modal title={modal === 'add' ? 'Add Chemical' : 'Edit Chemical'} onClose={() => setModal(null)}>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><F label="Chemical Name"><input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} /></F></div>
                <F label="Batch Number"><input className="input" value={form.batch_number} onChange={e => setForm({...form, batch_number: e.target.value})} /></F>
                <F label="Unit"><select className="input" value={form.unit} onChange={e => setForm({...form, unit: e.target.value})}><option>kg</option><option>liter</option><option>g</option><option>ml</option><option>ton</option><option>pcs</option></select></F>
                <F label="Quantity"><input type="number" step="0.01" className="input" value={form.quantity} onChange={e => setForm({...form, quantity: e.target.value})} /></F>
                <F label="Low Stock Threshold"><input type="number" step="0.01" className="input" value={form.low_stock_threshold} onChange={e => setForm({...form, low_stock_threshold: e.target.value})} /></F>
                <F label="Cost Price (PKR)"><input required type="number" step="0.01" className="input" value={form.cost_price} onChange={e => setForm({...form, cost_price: e.target.value})} /></F>
                <F label="Selling Price (PKR)"><input required type="number" step="0.01" className="input" value={form.selling_price} onChange={e => setForm({...form, selling_price: e.target.value})} /></F>
                <F label="Storage Location"><input className="input" value={form.storage_location} onChange={e => setForm({...form, storage_location: e.target.value})} /></F>
                <F label="Expiry Date"><input type="date" className="input" value={form.expiry_date} onChange={e => setForm({...form, expiry_date: e.target.value})} /></F>
                <div className="col-span-2"><F label="Hazard Category"><select className="input" value={form.hazard_category} onChange={e => setForm({...form, hazard_category: e.target.value})}>
                  {['NONE','FLAMMABLE','CORROSIVE','TOXIC','OXIDIZING','EXPLOSIVE'].map(h => <option key={h}>{h}</option>)}
                </select></F></div>
                <div className="col-span-2"><F label="Description"><textarea className="input" rows={2} value={form.description} onChange={e => setForm({...form, description: e.target.value})} /></F></div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => setModal(null)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
                  {saving ? <FiLoader className="animate-spin" size={16} /> : modal === 'add' ? 'Add Chemical' : 'Save Changes'}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}
