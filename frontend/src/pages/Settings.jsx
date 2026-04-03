import React, { useEffect, useState } from 'react'
import { useAuthStore } from '../store'
import { authApi, backupApi, settingsApi } from '../api'
import { FiUsers, FiUserPlus, FiLock, FiLoader, FiEdit2, FiAlertOctagon, FiImage, FiUpload, FiTrash2, FiCheck } from 'react-icons/fi'
import { Modal } from './PartyPage'
import toast from 'react-hot-toast'
import { useRef } from 'react'

const PERMISSIONS_LIST = [
  { id: 'DASHBOARD', label: 'Dashboard Page' },
  { id: 'INVENTORY', label: 'Inventory Module' },
  { id: 'PURCHASES', label: 'Purchases Module' },
  { id: 'SALES', label: 'Sales Module' },
  { id: 'PARTIES', label: 'Suppliers & Customers' },
  { id: 'FINANCE', label: 'Finance (Ledger, Expenses, P&L)' },
  { id: 'REPORTS', label: 'Reports Download' },
  { id: 'BACKUP', label: 'System Backup' }
];

export default function Settings() {
  const { user } = useAuthStore()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)

  const [modalType, setModalType] = useState(null)
  const [form, setForm] = useState({ id: null, name: '', email: '', password: '', role: 'STAFF', permissions: [], is_active: true })
  const [saving, setSaving] = useState(false)
  const [resetPhrase, setResetPhrase] = useState('')
  const [resetting, setResetting] = useState(false)
  const [company, setCompany] = useState({ name: 'CHEM ERP', tagline: 'Chemical Business Management System' })
  const [logoUrl, setLogoUrl] = useState(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const fileInputRef = useRef(null)

  const load = async () => {
    if (user?.role !== 'ADMIN') return setLoading(false)
    setLoading(true)
    try {
      const res = await authApi.listUsers()
      setUsers(res.data)
    } catch {
      toast.error('Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  const loadCompany = async () => {
    try {
      const res = await settingsApi.getCompany()
      setCompany(res.data)
      if (res.data.has_logo) setLogoUrl(`/api/settings/logo?t=${Date.now()}`)
      else setLogoUrl(null)
    } catch {}
  }

  useEffect(() => { load(); loadCompany() }, [user])

  const handleSaveUser = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      if (modalType === 'add') {
        const payload = { ...form }
        delete payload.id
        delete payload.is_active
        await authApi.register(payload)
        toast.success('User added successfully')
      } else if (modalType === 'edit') {
        const payload = { name: form.name, role: form.role, is_active: form.is_active, permissions: form.permissions }
        if (form.password) payload.password = form.password
        await authApi.updateUser(form.id, payload)
        toast.success('User updated successfully')
      }
      setModalType(null)
      load()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save user')
    } finally { setSaving(false) }
  }

  const togglePermission = (permId) => {
    setForm(prev => {
      if (prev.permissions.includes(permId)) {
        return { ...prev, permissions: prev.permissions.filter(p => p !== permId) }
      }
      return { ...prev, permissions: [...prev.permissions, permId] }
    })
  }

  const handleReset = async () => {
    if (resetPhrase !== 'RESET-CHEMERP-CONFIRM') {
      return toast.error('Incorrect security phrase')
    }
    if (!confirm('⚠️ FINAL WARNING: This will permanently delete ALL sales, purchases, inventory, customers, suppliers and ledger data. A backup will be created first. Continue?')) return
    setResetting(true)
    try {
      await backupApi.resetSoftware(resetPhrase)
      toast.success('Software reset complete! Reloading...')
      setTimeout(() => window.location.reload(), 2000)
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Reset failed')
    } finally {
      setResetting(false)
      setResetPhrase('')
    }
  }

  const handleLogoUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      await settingsApi.uploadLogo(file)
      setLogoUrl(`/api/settings/logo?t=${Date.now()}`)
      toast.success('Logo uploaded!')
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Upload failed')
    } finally { setUploadingLogo(false) }
  }

  const handleDeleteLogo = async () => {
    try {
      await settingsApi.deleteLogo()
      setLogoUrl(null)
      toast.success('Logo removed')
    } catch {
      toast.error('Failed to remove logo')
    }
  }

  const handleSaveCompany = async () => {
    try {
      await settingsApi.updateCompany(company)
      toast.success('Company info saved!')
    } catch {
      toast.error('Failed to save company info')
    }
  }

  if (user?.role !== 'ADMIN') {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center max-w-md mx-auto">
        <FiLock className="text-gray-300 dark:text-gray-700 w-24 h-24 mb-6" />
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Access Restricted</h2>
        <p className="text-gray-500">Only administrators can access system settings &amp; user management.</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div><h1 className="page-title">System Settings</h1><p className="page-subtitle">Manage system users, roles, and global configurations</p></div>
        <button className="btn-primary" onClick={() => { setForm({ id: null, name: '', email: '', password: '', role: 'STAFF', permissions: [], is_active: true }); setModalType('add') }}>
          <FiUserPlus size={16} /> New User
        </button>
      </div>

      <div className="card">
        <div className="px-6 py-4 border-b border-surface-border dark:border-surface-border-dark flex items-center gap-3 bg-gray-50 dark:bg-gray-800/50">
          <FiUsers className="text-brand-500" size={18} />
          <h2 className="font-semibold text-gray-900 dark:text-white">User Management</h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-10"><FiLoader className="animate-spin text-brand-500" size={24} /></div>
        ) : (
          <div className="table-wrapper rounded-none border-x-0 border-b-0">
            <table className="table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td className="font-medium text-gray-900 dark:text-gray-200">{u.name} {u.id === user.id && '(You)'}</td>
                    <td className="text-gray-500">{u.email}</td>
                    <td>
                      <span className={`badge ${u.role === 'ADMIN' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' : u.role === 'MANAGER' ? 'badge-blue' : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'}`}>
                        {u.role}
                      </span>
                    </td>
                    <td>
                      <span className={u.is_active ? 'text-emerald-500 text-xs font-bold' : 'text-red-500 text-xs font-bold'}>
                        {u.is_active ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </td>
                    <td>
                      <button onClick={() => { setForm({ id: u.id, name: u.name, email: u.email, password: '', role: u.role, permissions: u.permissions || [], is_active: u.is_active }); setModalType('edit') }} className="text-brand-500 hover:text-brand-700 bg-brand-50 dark:bg-brand-900/30 p-1.5 rounded-lg">
                        <FiEdit2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalType && (
        <Modal title={modalType === 'add' ? 'Create New User' : 'Edit User'} onClose={() => setModalType(null)}>
          <form onSubmit={handleSaveUser} className="space-y-4">
            <div className="space-y-3">
              <div><label className="label">Full Name *</label><input required className="input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} /></div>
              <div><label className="label">Email *</label><input required={modalType === 'add'} disabled={modalType === 'edit'} type="email" className="input disabled:opacity-50" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
              <div><label className="label">{modalType === 'add' ? 'Temporary Password *' : 'Reset Password (optional)'}</label><input required={modalType === 'add'} type="password" minLength={6} className="input" value={form.password} onChange={e => setForm({...form, password: e.target.value})} /></div>

              {modalType === 'edit' && (
                <div><label className="label">Account Status</label>
                  <select className="input" value={form.is_active} onChange={e => setForm({...form, is_active: e.target.value === 'true'})}>
                    <option value="true">Active</option>
                    <option value="false">Disabled</option>
                  </select></div>
              )}

              <div>
                <label className="label">Role *</label>
                <select required className="input" value={form.role} onChange={e => setForm({...form, role: e.target.value})}>
                  <option value="STAFF">Staff (Basic Access)</option>
                  <option value="MANAGER">Manager (Elevated Privileges)</option>
                  <option value="ADMIN">Admin (Full System Override)</option>
                </select>
              </div>

              {form.role !== 'ADMIN' && (
                <div className="pt-2 border-t mt-4 border-surface-border dark:border-surface-border-dark">
                  <label className="label mb-2">Granular Module Permissions</label>
                  <p className="text-xs text-gray-500 mb-3 block">Select which specific pages this user is allowed to access.</p>
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                    {PERMISSIONS_LIST.map(p => (
                      <label key={p.id} className="flex items-center gap-2 cursor-pointer p-2 rounded border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                        <input type="checkbox" className="rounded text-brand-500" checked={form.permissions.includes(p.id)} onChange={() => togglePermission(p.id)} />
                        <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{p.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-3 pt-4">
              <button type="button" className="btn-secondary flex-1" onClick={() => setModalType(null)}>Cancel</button>
              <button type="submit" disabled={saving} className="btn-primary flex-1 justify-center">{saving ? <FiLoader className="animate-spin" size={16} /> : modalType === 'add' ? 'Create User' : 'Save Changes'}</button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── Company Branding ──────────────────────────────────────────── */}
      <div className="card">
        <div className="px-6 py-4 border-b border-surface-border dark:border-surface-border-dark flex items-center gap-3 bg-gray-50 dark:bg-gray-800/50">
          <FiImage className="text-brand-500" size={18} />
          <h2 className="font-semibold text-gray-900 dark:text-white">Company Branding</h2>
          <span className="text-xs text-gray-400 ml-1">Used on all PDF bills and reports</span>
        </div>
        <div className="p-6 space-y-6">
          <div className="flex items-start gap-6">
            <div className="flex-shrink-0">
              <div className="w-36 h-20 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl flex items-center justify-center overflow-hidden bg-gray-50 dark:bg-gray-800">
                {logoUrl
                  ? <img src={logoUrl} alt="Company Logo" className="object-contain w-full h-full p-1" />
                  : <div className="text-center text-gray-400"><FiImage size={28} className="mx-auto mb-1" /><p className="text-xs">No Logo</p></div>
                }
              </div>
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1">Company Logo</p>
                <p className="text-xs text-gray-500">Upload your logo. It will appear on every invoice bill and PDF report, replacing the "CHEM ERP" text. A faded watermark version will also appear in the background of all PDFs.</p>
              </div>
              <div className="flex gap-2">
                <input type="file" accept="image/*" ref={fileInputRef} className="hidden" onChange={handleLogoUpload} />
                <button onClick={() => fileInputRef.current?.click()} disabled={uploadingLogo} className="btn-primary text-sm">
                  {uploadingLogo ? <FiLoader className="animate-spin" size={14} /> : <FiUpload size={14} />}
                  {logoUrl ? 'Replace Logo' : 'Upload Logo'}
                </button>
                {logoUrl && (
                  <button onClick={handleDeleteLogo} className="btn-secondary text-sm text-red-500 hover:text-red-700">
                    <FiTrash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-surface-border dark:border-surface-border-dark">
            <div>
              <label className="label">Company Name</label>
              <input className="input" value={company.name} onChange={e => setCompany({...company, name: e.target.value})} placeholder="Your Company Name" />
            </div>
            <div>
              <label className="label">Tagline / Subtitle</label>
              <input className="input" value={company.tagline || ''} onChange={e => setCompany({...company, tagline: e.target.value})} placeholder="e.g. Chemical Business Management" />
            </div>
          </div>
          <button onClick={handleSaveCompany} className="btn-primary text-sm">
            <FiCheck size={14} /> Save Company Info
          </button>
        </div>
      </div>

      {/* ── Danger Zone ─────────────────────────────────────────────── */}
      <div className="card border-2 border-red-300 dark:border-red-800">
        <div className="px-6 py-4 border-b border-red-200 dark:border-red-800 flex items-center gap-3 bg-red-50 dark:bg-red-900/20">
          <FiAlertOctagon className="text-red-600" size={18} />
          <h2 className="font-semibold text-red-700 dark:text-red-400">Danger Zone — Reset Software</h2>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-400">
            This will <strong>permanently delete all business data</strong> — sales, purchases, inventory, customers, suppliers, ledger, and expenses.
            <span className="text-emerald-600 font-semibold"> A backup is automatically created before reset.</span> Admin user accounts are preserved.
          </p>
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl p-3">
            <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">To confirm, type the security phrase exactly:</p>
            <code className="text-sm font-bold text-amber-900 dark:text-amber-200 block mt-1">RESET-CHEMERP-CONFIRM</code>
          </div>
          <div className="flex gap-3">
            <input
              type="text"
              className="input flex-1"
              placeholder="Type security phrase here..."
              value={resetPhrase}
              onChange={e => setResetPhrase(e.target.value)}
            />
            <button
              onClick={handleReset}
              disabled={resetting || resetPhrase !== 'RESET-CHEMERP-CONFIRM'}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-red-300 dark:disabled:bg-red-900 text-white rounded-xl font-semibold text-sm transition-colors flex items-center gap-2 whitespace-nowrap"
            >
              {resetting ? <FiLoader className="animate-spin" size={15} /> : <FiAlertOctagon size={15} />}
              Reset All Data
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
