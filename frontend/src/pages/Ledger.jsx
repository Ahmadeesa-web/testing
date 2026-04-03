import React, { useEffect, useState } from 'react'
import { financeApi, suppliersApi, customersApi, exportApi } from '../api'
import { FiLoader, FiArrowDownLeft, FiArrowUpRight, FiDownload } from 'react-icons/fi'
import { fmt, downloadBlob } from '../utils'
import toast from 'react-hot-toast'

export default function Ledger() {
  const [type, setType] = useState('supplier')
  const [entities, setEntities] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const fetchEntities = async () => {
      try {
        const api = type === 'supplier' ? suppliersApi : customersApi
        const res = await api.list()
        setEntities(res.data)
        if (res.data.length > 0) setSelectedId(res.data[0].id)
        else {
          setEntries([])
          setSelectedId('')
        }
      } catch (err) {
        setEntities([])
        setEntries([])
        console.error(err)
        toast.error(`Failed to load ${type}s`)
      }
    }
    fetchEntities()
  }, [type])

  useEffect(() => {
    if (!selectedId) {
      setEntries([])
      return
    }
    const fetchLedger = async () => {
      setLoading(true)
      try {
        const apiCall = type === 'supplier' ? financeApi.supplierLedger : financeApi.customerLedger
        const res = await apiCall(selectedId)
        setEntries(res.data)
      } catch (err) {
        setEntries([])
        console.error(err)
        toast.error('Failed to load ledger details')
      } finally {
        setLoading(false)
      }
    }
    fetchLedger()
  }, [selectedId, type])

  const selectedEntity = entities.find(e => e.id === Number(selectedId));

  const handleDownloadPDF = async () => {
    if (!selectedId) return;
    try {
      toast.loading("Generating Ledger PDF...", { id: 'pdf' })
      const res = await exportApi.ledger(type, selectedId);
      downloadBlob(res.data, `${type}_ledger_${selectedId}.pdf`)
      toast.success("Ledger Downloaded", { id: 'pdf' })
    } catch {
      toast.error("Failed to download Ledger", { id: 'pdf' })
    }
  }

  return (
    <div className="space-y-5">
      <div className="page-header mb-2 flex justify-between items-end">
        <div><h1 className="page-title">Entity Ledger</h1><p className="page-subtitle">Track debits, credits, and running balances for parties</p></div>
        {selectedId && (
          <button onClick={handleDownloadPDF} className="btn-secondary whitespace-nowrap"><FiDownload size={15}/> Download PDF</button>
        )}
      </div>

      <div className="flex flex-wrap gap-4 items-center bg-white dark:bg-gray-900 p-4 rounded-xl border border-surface-border dark:border-surface-border-dark">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name="eType" checked={type === 'supplier'} onChange={() => setType('supplier')} />
          <span className="text-sm font-medium">Supplier Ledger</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name="eType" checked={type === 'customer'} onChange={() => setType('customer')} />
          <span className="text-sm font-medium">Customer Ledger</span>
        </label>
        <div className="h-6 w-px bg-gray-300 dark:bg-gray-700 mx-2" />
        <select className="input max-w-xs" value={selectedId} onChange={e => setSelectedId(e.target.value)}>
          {entities.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
          {entities.length === 0 && <option value="">No {type}s found</option>}
        </select>
      </div>

      {!loading && selectedEntity && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-surface-border-dark p-4 rounded-xl">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Billed</p>
            <p className="text-xl font-semibold text-gray-800 dark:text-white">{fmt.currency(selectedEntity.total_billed)}</p>
          </div>
          <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-surface-border-dark p-4 rounded-xl">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Paid</p>
            <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{fmt.currency(selectedEntity.total_paid)}</p>
          </div>
          <div className="bg-white dark:bg-gray-900 border border-surface-border dark:border-surface-border-dark p-4 rounded-xl">
            <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Amount Remaining (Balance)</p>
            <p className={`text-xl font-bold ${selectedEntity.balance > 0 ? (type === 'customer' ? 'text-emerald-600' : 'text-red-600') : selectedEntity.balance < 0 ? (type === 'customer' ? 'text-red-600' : 'text-emerald-600') : 'text-gray-800 dark:text-white'}`}>
              {fmt.currency(Math.abs(selectedEntity.balance))} {selectedEntity.balance > 0 ? (type === 'customer' ? 'Dr' : 'Cr') : selectedEntity.balance < 0 ? (type === 'customer' ? 'Cr' : 'Dr') : ''}
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : (
        <div className="table-wrapper overflow-x-auto">
          <table className="table w-full text-sm">
            <thead>
              <tr>
                <th className="whitespace-nowrap">Date</th>
                <th>Description</th>
                <th>Products</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Price/Unit</th>
                <th className="text-right">Debit</th>
                <th className="text-right">Credit</th>
                <th className="text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 && <tr><td colSpan={7} className="text-center py-10 text-gray-400">No ledger entries for this {type}.</td></tr>}
              {entries.map(e => (
                <tr key={e.id || 'opening'} className={!e.id ? 'bg-indigo-50/50 dark:bg-indigo-900/10' : ''}>
                  <td className="whitespace-nowrap font-medium">{fmt.date(e.date)}</td>
                  <td className="max-w-[180px]">
                    <div className="text-gray-800 dark:text-gray-100 text-xs leading-snug font-semibold">{e.description}</div>
                    {e.reference_type !== 'SYSTEM' && <div className="text-xs text-gray-400 mt-0.5">{e.reference_type} {e.reference_id ? `#${e.reference_id}` : ''}</div>}
                  </td>
                  <td className="max-w-[200px]">
                    {e.items && e.items.length > 0 ? (
                      <ul className="space-y-0.5">
                        {e.items.map((item, i) => (
                          <li key={i} className="text-xs text-gray-700 dark:text-gray-300 font-medium">{item.name}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-gray-400 italic">—</span>
                    )}
                  </td>
                  <td className="text-right align-top">
                    {e.items && e.items.length > 0 ? (
                      <ul className="space-y-0.5">
                        {e.items.map((item, i) => (
                          <li key={i} className="text-xs text-gray-500 dark:text-gray-400">{item.quantity} {item.unit || ''}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="text-right align-top">
                    {e.items && e.items.length > 0 ? (
                      <ul className="space-y-0.5">
                        {e.items.map((item, i) => (
                          <li key={i} className="text-xs font-medium text-indigo-600 dark:text-indigo-400 whitespace-nowrap">{fmt.currency(item.unit_price)}</li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="text-right align-top">
                    {e.entry_type === 'DEBIT' ? (
                      <span className="flex items-center justify-end gap-1 text-red-500 font-semibold">
                        <FiArrowUpRight size={13}/>{fmt.currency(e.amount)}
                      </span>
                    ) : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="text-right align-top">
                    {e.entry_type === 'CREDIT' ? (
                      <span className="flex items-center justify-end gap-1 text-emerald-500 font-semibold">
                        <FiArrowDownLeft size={13}/>{fmt.currency(e.amount)}
                      </span>
                    ) : <span className="text-gray-300">—</span>}
                  </td>
                  <td className="text-right align-top font-bold text-gray-900 dark:text-white whitespace-nowrap">
                    {fmt.currency(Math.abs(e.balance_after))} {e.balance_after >= 0 ? (type === 'customer' ? 'Dr' : 'Cr') : (type === 'customer' ? 'Cr' : 'Dr')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
