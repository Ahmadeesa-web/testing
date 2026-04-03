import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { FiDatabase, FiDownload, FiRefreshCcw, FiTrash2, FiLoader } from 'react-icons/fi'
import { backupApi } from '../api'
import { fmt, downloadBlob } from '../utils'
import toast from 'react-hot-toast'

export default function Backup() {
  const [backups, setBackups] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await backupApi.list()
      setBackups(res.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const handleCreate = async () => {
    setCreating(true)
    try {
      await backupApi.create()
      toast.success("Backup created successfully")
      load()
    } catch {} finally { setCreating(false) }
  }

  const handleDownload = async (filename) => {
    try {
      toast.loading("Downloading...", { id: "dl" })
      const res = await backupApi.download(filename)
      downloadBlob(res.data, filename)
      toast.success("Downloaded", { id: "dl" })
    } catch {
      toast.error("Failed to download", { id: "dl" })
    }
  }

  const handleRestore = async (filename) => {
    if (!confirm(`RESTORE ${filename}? This will OVERWRITE your current database and CANNOT be undone.`)) return
    try {
      toast.loading("Restoring Database...", { id: "res" })
      const res = await backupApi.restore(filename)
      toast.success(res.data.message, { id: "res" })
      if(confirm("Database restored. Refresh the page to load new data?")) window.location.reload()
    } catch (err) {
      toast.error("Restore failed", { id: "res" })
    }
  }

  const handleDelete = async (filename) => {
    if (!confirm(`Delete backup ${filename}?`)) return
    await backupApi.delete(filename)
    toast.success("Deleted")
    load()
  }

  const [resetPhrase, setResetPhrase] = useState('')
  const handleReset = async () => {
    if (!confirm("Are you ABSOLUTELY sure? This will wipe all business data!")) return
    try {
      toast.loading("Resetting System...", { id: 'reset' })
      const res = await backupApi.resetSoftware({ security_phrase: resetPhrase })
      toast.success(res.data.message, { id: 'reset' })
      setResetPhrase('')
      load()
    } catch (err) {
      toast.error(err.response?.data?.detail || "Reset failed", { id: 'reset' })
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pt-4 pb-20">
      <div className="text-center">
         <div className="w-16 h-16 bg-brand-100 dark:bg-brand-900/30 text-brand-600 dark:text-brand-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
           <FiDatabase size={32} />
         </div>
         <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">System Backup & Recovery</h1>
         <p className="text-gray-500 max-w-lg mx-auto mb-6">Create manual snapshots, restore previous states, or download database files for offline safekeeping.</p>
         
         <button onClick={handleCreate} disabled={creating} className="btn-primary shadow-lg shadow-brand-500/30">
           {creating ? <FiLoader className="animate-spin" size={18} /> : <FiDatabase size={18} />}
           Create New Backup Now
         </button>
      </div>

      <div className="card mt-10">
        <div className="px-6 py-4 border-b border-surface-border dark:border-surface-border-dark flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
           <h2 className="font-semibold text-gray-900 dark:text-white">Available Backup Snapshots</h2>
           <span className="text-xs font-semibold text-gray-500 uppercase">Auto-backups run daily at 2:00 AM</span>
        </div>
        
        {loading ? (
          <div className="flex justify-center py-10"><FiLoader className="animate-spin text-brand-500" size={24} /></div>
        ) : (
          <div className="table-wrapper rounded-none border-x-0 border-b-0">
            <table className="table">
              <thead><tr><th>Snapshot File</th><th>Size</th><th>Created At</th><th>Actions</th></tr></thead>
              <tbody>
                {backups.length === 0 && <tr><td colSpan={4} className="text-center py-8 text-gray-400">No backups available yet.</td></tr>}
                {backups.map(b => (
                  <tr key={b.filename}>
                    <td><div className="font-mono text-sm text-gray-900 dark:text-gray-300">{b.filename}</div></td>
                    <td>{(b.size_bytes / 1024).toFixed(1)} KB</td>
                    <td className="whitespace-nowrap">{fmt.date(b.created_at)} at {new Date(b.created_at).toLocaleTimeString()}</td>
                    <td>
                      <div className="flex gap-2">
                        <button onClick={() => handleDownload(b.filename)} title="Download SQLite DB" className="btn-secondary py-1.5 px-3 text-xs">
                          <FiDownload size={14} /> Download
                        </button>
                        <button onClick={() => handleRestore(b.filename)} title="Restore via this backup" className="btn-secondary py-1.5 px-3 text-xs bg-red-50 text-red-600 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/30 hover:bg-red-100">
                          <FiRefreshCcw size={14} /> Restore
                        </button>
                        <button onClick={() => handleDelete(b.filename)} className="p-2 text-red-400 hover:bg-red-50 hover:text-red-600 rounded-lg transition-colors">
                           <FiTrash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-12 p-6 border-2 border-red-100 dark:border-red-900/20 rounded-2xl bg-red-50/30 dark:bg-red-900/5">
        <h3 className="text-red-600 dark:text-red-400 font-bold flex items-center gap-2 mb-2">
          <FiTrash2 /> Danger Zone: Factory Reset
        </h3>
        <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
          Wipe all business data (Sales, Purchases, Inventory, Ledger, etc.) and reset the system to its initial state.
          The administrator account will be preserved. **A backup will be created automatically before reset.**
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input type="text" placeholder="Type RESET-CHEMERP-CONFIRM to verify"
            className="input flex-1 border-red-200 focus:border-red-500" value={resetPhrase} onChange={e=>setResetPhrase(e.target.value)} />
          <button onClick={handleReset} disabled={resetPhrase !== 'RESET-CHEMERP-CONFIRM'}
            className="btn-primary bg-red-600 border-none hover:bg-red-700 disabled:opacity-50 disabled:bg-gray-400">
            Reset All Data
          </button>
        </div>
      </div>
    </div>
  )
}
