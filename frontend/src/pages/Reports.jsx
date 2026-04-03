import React, { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { FiFileText, FiDownload, FiLoader, FiCalendar, FiPlus, FiTrash2 } from 'react-icons/fi'
import { financeApi, exportApi } from '../api'
import { fmt, downloadBlob } from '../utils'
import toast from 'react-hot-toast'

export default function Reports() {
  const [tab, setTab] = useState('pl') // 'pl' | 'bs' | 'oe' | 'equity'
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState(null)
  const [dates, setDates] = useState({
    from: new Date(new Date().getFullYear(), 0, 1).toISOString().split('T')[0],
    to: new Date().toISOString().split('T')[0]
  })
  
  // Equity Transactions state
  const [equityTxs, setEquityTxs] = useState([])
  const [showEquityModal, setShowEquityModal] = useState(false)
  const [equityForm, setEquityForm] = useState({ date: new Date().toISOString().split('T')[0], amount: '', transaction_type: 'INVESTMENT', description: '' })

  const loadReport = async () => {
    setLoading(true)
    try {
      if (tab === 'pl') {
        const res = await financeApi.profitLoss({ from_date: dates.from, to_date: dates.to })
        setData(res.data)
      } else if (tab === 'bs') {
        const res = await financeApi.balanceSheet({ as_of: dates.to })
        setData(res.data)
      } else if (tab === 'oe') {
        const res = await financeApi.ownersEquity({ from_date: dates.from, to_date: dates.to })
        setData(res.data)
      } else if (tab === 'equity') {
        const res = await financeApi.listEquityTransactions()
        setEquityTxs(res.data)
      }
    } catch (err) {
      console.error("Report load error:", err)
      toast.error(err?.response?.data?.detail || 'Failed to load report. Check dates and try again.')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadReport() }, [tab, dates])

  const downloadPdf = async () => {
    try {
      toast.loading("Generating PDF...", { id: 'pdf' })
      let res;
      if (tab === 'pl') res = await exportApi.incomeStatement(dates.from, dates.to)
      else if (tab === 'bs') res = await exportApi.balanceSheet(dates.to)
      else if (tab === 'oe') res = await exportApi.ownersEquity(dates.from, dates.to)
      else if (tab === 'equity') res = await exportApi.equityHistory()
      
      if (res) {
        const filename = `${tab}_report_${new Date().getTime()}.pdf`
        downloadBlob(res.data, filename)
        toast.success('PDF Downloaded', { id: 'pdf' })
      }
    } catch (err) {
      toast.error('Failed to download PDF', { id: 'pdf' })
    }
  }

  const handleEquitySubmit = async (e) => {
    e.preventDefault()
    try {
      await financeApi.createEquityTransaction({ ...equityForm, amount: Number(equityForm.amount) })
      toast.success('Transaction added')
      setShowEquityModal(false)
      setEquityForm({ date: new Date().toISOString().split('T')[0], amount: '', transaction_type: 'INVESTMENT', description: '' })
      loadReport()
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Failed to save transaction')
    }
  }

  const deleteEquityTx = async (id) => {
    if (!confirm('Delete this transaction?')) return
    await financeApi.deleteEquityTransaction(id)
    loadReport()
  }

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Financial Reports</h1>
          <p className="page-subtitle">Income Statement, Balance Sheet & Equity</p>
        </div>
        <div className="flex gap-2">
          {tab !== 'equity' && (
            <button className="btn-secondary" onClick={downloadPdf}>
              <FiDownload size={16} /> Download PDF
            </button>
          )}
          {tab === 'equity' && (
            <button className="btn-primary" onClick={() => setShowEquityModal(true)}>
              <FiPlus size={16} /> Record Transaction
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-surface-border dark:border-surface-border-dark">
        {[
          { id: 'pl', label: 'Income Statement (P&L)' },
          { id: 'bs', label: 'Balance Sheet' },
          { id: 'oe', label: "Owner's Equity" },
          { id: 'equity', label: "Equity History" },
        ].map(t => (
          <button key={t.id} onClick={() => { setTab(t.id); setData(null) }}
            className={`px-6 py-3 text-sm font-medium transition-colors relative
              ${tab === t.id ? 'text-brand-600 dark:text-brand-400' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}>
            {t.label}
            {tab === t.id && <motion.div layoutId="tab-underline" className="absolute bottom-0 left-0 right-0 h-0.5 bg-brand-500" />}
          </button>
        ))}
      </div>

      {/* Date Filters */}
      {tab !== 'equity' && (
        <div className="flex gap-4 items-center bg-white dark:bg-gray-900 p-4 rounded-xl border border-surface-border dark:border-surface-border-dark">
          <div className="flex items-center gap-2">
            <FiCalendar className="text-gray-400" />
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">Period:</span>
          </div>
          {tab !== 'bs' && <input type="date" className="input py-1 text-sm w-40" value={dates.from} onChange={e => setDates({...dates, from: e.target.value})} />}
          <span className="text-gray-400">to</span>
          <input type="date" className="input py-1 text-sm w-40" value={dates.to} onChange={e => setDates({...dates, to: e.target.value})} />
        </div>
      )}

      {/* Report Content */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl border border-surface-border dark:border-surface-border-dark overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex justify-center py-20"><FiLoader className="animate-spin text-brand-500" size={32} /></div>
        ) : tab === 'equity' ? (
          <div className="table-wrapper">
             <table className="table">
               <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Description</th><th>Actions</th></tr></thead>
               <tbody>
                 {equityTxs.map(tx => (
                   <tr key={tx.id}>
                     <td>{fmt.date(tx.date)}</td>
                     <td><span className={`badge ${tx.transaction_type === 'INVESTMENT' ? 'badge-green' : 'badge-red'}`}>{tx.transaction_type}</span></td>
                     <td className="font-semibold">{fmt.currency(tx.amount)}</td>
                     <td className="text-gray-500">{tx.description}</td>
                     <td><button onClick={() => deleteEquityTx(tx.id)} className="text-red-400 hover:text-red-600"><FiTrash2 size={15} /></button></td>
                   </tr>
                 ))}
               </tbody>
             </table>
          </div>
        ) : data ? (
           <ReportView type={tab} data={data} />
        ) : (
          <div className="py-20 text-center text-gray-400">Select parameters to generate report</div>
        )}
      </div>

      {/* Equity Modal */}
      {showEquityModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 w-full max-w-md">
            <h2 className="text-lg font-bold mb-4">Record Equity Transaction</h2>
            <form onSubmit={handleEquitySubmit} className="space-y-4">
              <div><label className="label">Date</label><input type="date" required className="input" value={equityForm.date} onChange={e=>setEquityForm({...equityForm, date:e.target.value})} /></div>
              <div><label className="label">Type</label><select className="input" value={equityForm.transaction_type} onChange={e=>setEquityForm({...equityForm, transaction_type:e.target.value})}><option value="INVESTMENT">Investment</option><option value="WITHDRAWAL">Withdrawal (Drawings)</option></select></div>
              <div><label className="label">Amount (PKR)</label><input type="number" required className="input" value={equityForm.amount} onChange={e=>setEquityForm({...equityForm, amount:e.target.value})} /></div>
              <div><label className="label">Description</label><textarea className="input" value={equityForm.description} onChange={e=>setEquityForm({...equityForm, description:e.target.value})} /></div>
              <div className="flex gap-3">
                <button type="button" className="btn-secondary flex-1" onClick={()=>setShowEquityModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary flex-1 justify-center">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function ReportView({ type, data }) {
  if (type === 'pl') return (
    <div className="p-8 max-w-2xl mx-auto space-y-8">
      <div className="text-center border-b pb-6">
        <h2 className="text-2xl font-bold">Income Statement</h2>
        <p className="text-gray-500">For the period {fmt.date(data.period_start)} to {fmt.date(data.period_end)}</p>
      </div>
      <div className="space-y-4">
        <Row label="Total Revenue (Sales)" value={data.total_revenue} bold />
        <Row label="Cost of Goods Sold (COGS)" value={-data.total_cogs} />
        <div className="border-t pt-2 mt-2">
          <Row label="GROSS PROFIT" value={data.gross_profit} highlight />
        </div>
        <Row label="Operational Expenses" value={-data.total_operational_expenses} />
        <div className="border-t pt-2 mt-2">
          <Row label="NET PROFIT" value={data.net_profit} highlight />
        </div>
      </div>
      <div className="mt-10 p-4 bg-gray-50 dark:bg-gray-800 rounded-xl">
        <Row label="Asset Investments (Not in P&L)" value={data.total_asset_expenses} />
      </div>
    </div>
  )

  if (type === 'bs') return (
    <div className="p-8 max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12">
      <div className="space-y-6">
        <h3 className="text-lg font-bold border-b pb-2 text-brand-600">ASSETS</h3>
        <div className="space-y-3">
          <Row label="Cash & Bank" value={data.cash_balance} />
          <Row label="Inventory Value" value={data.inventory_value} />
          <Row label="Accounts Receivable" value={data.accounts_receivable} />
          <Row label="Fixed/Other Assets" value={data.other_assets} />
          <div className="border-t pt-2">
            <Row label="TOTAL ASSETS" value={data.total_assets} highlight />
          </div>
        </div>
      </div>
      <div className="space-y-8">
        <div>
          <h3 className="text-lg font-bold border-b pb-2 text-red-600">LIABILITIES</h3>
          <div className="space-y-3">
            <Row label="Accounts Payable" value={data.accounts_payable} />
            <Row label="Other Liabilities" value={data.other_liabilities} />
            <div className="border-t pt-2">
              <Row label="TOTAL LIABILITIES" value={data.total_liabilities} highlight />
            </div>
          </div>
        </div>
        <div>
          <h3 className="text-lg font-bold border-b pb-2 text-green-600">EQUITY</h3>
          <div className="space-y-3">
            <Row label="Owner's Equity" value={data.owner_equity} />
            <div className="border-t pt-2">
              <Row label="TOTAL LIABILITIES & EQUITY" value={data.total_liabilities + data.owner_equity} highlight />
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  if (type === 'oe') return (
    <div className="p-8 max-w-2xl mx-auto space-y-8">
      <div className="text-center border-b pb-6">
        <h2 className="text-2xl font-bold">Statement of Owner's Equity</h2>
        <p className="text-gray-500">For the period {fmt.date(data.period_start)} to {fmt.date(data.period_end)}</p>
      </div>
      <div className="space-y-4">
        <Row label="Beginning Equity" value={data.beginning_equity} />
        <Row label="Add: Net Income" value={data.net_income} />
        <Row label="Add: New Investments" value={data.investments} />
        <Row label="Less: Withdrawals (Drawings)" value={-data.withdrawals} />
        <div className="border-t-2 pt-2 mt-4">
          <Row label="ENDING EQUITY" value={data.ending_equity} highlight />
        </div>
      </div>
    </div>
  )

  return null
}

function Row({ label, value, bold, highlight }) {
  const isPositive = value >= 0
  const valueColor = isPositive
    ? 'text-blue-600 dark:text-blue-400'
    : 'text-red-600 dark:text-red-400'

  const highlightColor = isPositive
    ? 'text-blue-700 dark:text-blue-300'
    : 'text-red-700 dark:text-red-400'

  return (
    <div className={`flex justify-between items-center py-0.5 ${bold ? 'font-semibold' : ''}`}>
      <span className={highlight ? 'text-base font-bold text-gray-800 dark:text-gray-100' : 'text-gray-600 dark:text-gray-400'}>
        {label}
      </span>
      <span className={`font-semibold tabular-nums ${highlight ? `text-lg font-bold ${highlightColor}` : valueColor}`}>
        {value < 0 ? '- ' : ''}{fmt.currency(Math.abs(value))}
      </span>
    </div>
  )
}
