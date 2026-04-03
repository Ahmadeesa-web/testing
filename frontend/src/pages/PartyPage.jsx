import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiLoader, FiX, FiDollarSign } from 'react-icons/fi'
import { fmt } from '../utils'
import { financeApi } from '../api'
import toast from 'react-hot-toast'

const EMPTY_S = { name: '', contact_person: '', phone: '', email: '', address: '', notes: '' }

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

function PartyForm({ form, setForm, onSave, onCancel, saving, type }) {
  return (
    <form onSubmit={onSave} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="label">{type} Name *</label>
          <input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
        </div>
        <div><label className="label">Contact Person</label><input className="input" value={form.contact_person} onChange={e => setForm({...form, contact_person: e.target.value})} /></div>
        <div><label className="label">Phone</label><input className="input" value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} /></div>
        <div className="col-span-2"><label className="label">Email</label><input type="email" className="input" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
        <div className="col-span-2"><label className="label">Address</label><textarea className="input" rows={2} value={form.address} onChange={e => setForm({...form, address: e.target.value})} /></div>
        <div className="col-span-2"><label className="label">Notes</label><textarea className="input" rows={2} value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} /></div>
      </div>
      <div className="flex gap-3 pt-2">
        <button type="button" className="btn-secondary flex-1" onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">
          {saving ? <FiLoader className="animate-spin" size={16} /> : 'Save'}
        </button>
      </div>
    </form>
  )
}

function PartyPage({ title, subtitle, api, type }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(EMPTY_S)
  const [saving, setSaving] = useState(false)
  const [paymentModal, setPaymentModal] = useState(null)
  const [paymentForm, setPaymentForm] = useState({ amount: '', date: new Date().toISOString().split('T')[0], notes: '' })

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.list({ search: search || undefined })
      setItems(res.data)
    } catch (e) {
      toast.error('Failed to load list')
    } finally { setLoading(false) }
  }

  useEffect(() => { load() }, [search])

  const openAdd = () => { setForm(EMPTY_S); setModal('add') }
  const openEdit = (s) => { setForm(s); setModal('edit') }

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (modal === 'add') { await api.create(form); toast.success(`${type} added!`) }
      else { await api.update(form.id, form); toast.success('Updated!') }
      setModal(null); load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || `Failed to save ${type.toLowerCase()}`)
    } finally { setSaving(false) }
  }

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete "${name}"?`)) return
    try {
      await api.delete(id); toast.success('Deleted'); load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to delete')
    }
  }

  const handlePayment = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      const amount = Number(paymentForm.amount)
      if (!amount || amount <= 0) { toast.error('Please enter a valid amount'); setSaving(false); return }
      if (type === 'Customer') {
        await financeApi.recordCustomerPayment({ entity_id: paymentModal.id, amount, date: paymentForm.date, notes: paymentForm.notes })
      } else {
        await financeApi.recordSupplierPayment({ entity_id: paymentModal.id, amount, date: paymentForm.date, notes: paymentForm.notes })
      }
      toast.success('Payment recorded successfully')
      setPaymentModal(null)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Payment failed. Please try again.')
    } finally { setSaving(false) }
  }

  const openPayment = (s) => {
    setPaymentForm({ amount: '', date: new Date().toISOString().split('T')[0], notes: '' })
    setPaymentModal(s)
  }

  return (
    <div className="space-y-5">
      <div className="page-header">
        <div><h1 className="page-title">{title}</h1><p className="page-subtitle">{subtitle}</p></div>
        <button className="btn-primary" onClick={openAdd}><FiPlus size={16} />Add {type}</button>
      </div>
      <div className="relative max-w-sm">
        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
        <input className="input pl-9 py-2" placeholder={`Search ${title.toLowerCase()}...`} value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead><tr><th>Code</th><th>Name</th><th>Contact</th><th>Phone</th><th>Email</th><th>Total Billed</th><th>Total Paid</th><th>Balance</th><th>Actions</th></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={9} className="text-center py-10 text-gray-400">No {title.toLowerCase()} yet.</td></tr>}
              {items.map(s => (
                <tr key={s.id}>
                  <td>
                    <span className="inline-block font-mono text-xs font-bold px-2 py-0.5 rounded-lg bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 tracking-wider">
                      {s.unique_code || `#${s.id}`}
                    </span>
                  </td>
                  <td><div className="font-medium text-gray-900 dark:text-white">{s.name}</div>{s.address && <div className="text-xs text-gray-400">{s.address}</div>}</td>
                  <td>{s.contact_person || '—'}</td>
                  <td>{s.phone || '—'}</td>
                  <td>{s.email || '—'}</td>
                  <td className="text-gray-600 dark:text-gray-300 font-medium">{fmt.currency(s.total_billed)}</td>
                  <td className="text-emerald-600 dark:text-emerald-400 font-medium">{fmt.currency(s.total_paid)}</td>
                  <td>
                    <span className={`font-semibold ${s.balance > 0 ? (type === 'Customer' ? 'text-emerald-500' : 'text-red-500') : s.balance < 0 ? (type === 'Customer' ? 'text-red-500' : 'text-emerald-500') : 'text-gray-500'}`}>
                      {fmt.currency(Math.abs(s.balance))} {s.balance > 0 ? (type === 'Customer' ? 'Dr' : 'Cr') : s.balance < 0 ? (type === 'Customer' ? 'Cr' : 'Dr') : ''}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <button onClick={() => openPayment(s)} title="Process Payment" className="text-emerald-500 hover:text-emerald-700 bg-emerald-50 dark:bg-emerald-900/30 p-1.5 rounded-lg"><FiDollarSign size={15} /></button>
                      <button onClick={() => openEdit(s)} className="text-brand-500 hover:text-brand-700 p-1.5"><FiEdit2 size={15} /></button>
                      <button onClick={() => handleDelete(s.id, s.name)} className="text-red-400 hover:text-red-600 p-1.5"><FiTrash2 size={15} /></button>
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
          <Modal title={`${modal === 'add' ? 'Add' : 'Edit'} ${type}`} onClose={() => setModal(null)}>
            <PartyForm form={form} setForm={setForm} onSave={handleSave} onCancel={() => setModal(null)} saving={saving} type={type} />
          </Modal>
        )}
        {paymentModal && (
          <Modal title={type === 'Customer' ? `Receive Payment from ${paymentModal.name}` : `Send Payment to ${paymentModal.name}`} onClose={() => setPaymentModal(null)}>
            <div className="mb-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-xl">
              <p className="text-xs text-gray-500 mb-1">Current Balance</p>
              <p className={`text-lg font-bold ${paymentModal.balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                {fmt.currency(Math.abs(paymentModal.balance))} {paymentModal.balance > 0 ? 'Outstanding' : 'Credit'}
              </p>
            </div>
            <form onSubmit={handlePayment} className="space-y-4">
              <div><label className="label">Amount Paid</label><input type="number" step="0.01" required className="input" value={paymentForm.amount} onChange={e => setPaymentForm({...paymentForm, amount: e.target.value})} /></div>
              <div><label className="label">Date</label><input type="date" required className="input" value={paymentForm.date} onChange={e => setPaymentForm({...paymentForm, date: e.target.value})} /></div>
              <div><label className="label">Notes / Ref</label><textarea className="input" rows={2} value={paymentForm.notes} onChange={e => setPaymentForm({...paymentForm, notes: e.target.value})} /></div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => setPaymentModal(null)}>Cancel</button>
                <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center bg-emerald-500 hover:bg-emerald-600 border-none">
                  {saving ? <FiLoader className="animate-spin" size={16} /> : 'Record Payment'}
                </button>
              </div>
            </form>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  )
}

export { PartyPage, Modal }
