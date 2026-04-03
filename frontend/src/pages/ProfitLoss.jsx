import React, { useEffect, useState } from 'react'
import { financeApi } from '../api'
import { FiLoader, FiCalendar } from 'react-icons/fi'
import { fmt } from '../utils'

export default function ProfitLoss() {
  const d = new Date()
  const defaultStart = new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0]
  const defaultEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0]

  const [from, setFrom] = useState(defaultStart)
  const [to, setTo] = useState(defaultEnd)
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const res = await financeApi.profitLoss({ from_date: from, to_date: to })
      setReport(res.data)
    } catch {} finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const Row = ({ label, val, bold, indent, color, underline }) => (
    <div className={`flex justify-between py-2 border-b border-surface-border dark:border-surface-border-dark ${underline ? 'border-b-2' : ''}`}>
      <span className={`${bold ? 'font-bold' : ''} ${indent ? 'pl-4 text-gray-600 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100'} ${color || ''}`}>{label}</span>
      <span className={`${bold ? 'font-bold text-gray-900 dark:text-white' : 'text-gray-700 dark:text-gray-300'}`}>{fmt.currency(val)}</span>
    </div>
  )

  return (
    <div className="max-w-3xl mx-auto space-y-6 pt-4">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">Profit & Loss Statement</h1>
        <p className="text-gray-500 dark:text-gray-400 max-w-lg mx-auto">Auto-calculated statement based on verified sales, weighted COGS snapshots, and operational expenses.</p>
      </div>

      <div className="card p-4 flex flex-wrap justify-between items-end gap-4 bg-gray-50 dark:bg-gray-800/50">
        <div className="flex gap-4">
          <div><label className="label">From Date</label><input type="date" className="input" value={from} onChange={e => setFrom(e.target.value)} /></div>
          <div><label className="label">To Date</label><input type="date" className="input" value={to} onChange={e => setTo(e.target.value)} /></div>
        </div>
        <button className="btn-primary" onClick={load}><FiCalendar size={15}/> Generate Report</button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><FiLoader className="animate-spin text-brand-500" size={28} /></div>
      ) : report ? (
        <div className="card overflow-hidden">
          <div className="bg-brand-600 text-white p-5 text-center">
             <h2 className="text-xl font-bold">Income Statement</h2>
             <p className="text-brand-100 text-sm">{fmt.date(report.period_start)} — {fmt.date(report.period_end)}</p>
          </div>
          <div className="p-6 md:p-10 text-sm md:text-base">
             
             {/* Income */}
             <div className="mb-6">
               <h3 className="font-bold text-brand-600 dark:text-brand-400 uppercase tracking-wide mb-3 text-xs">Income</h3>
               <Row label="Sales Revenue" val={report.total_revenue} bold={true} />
             </div>

             {/* COGS */}
             <div className="mb-6">
               <h3 className="font-bold text-brand-600 dark:text-brand-400 uppercase tracking-wide mb-3 text-xs">Cost of Goods Sold</h3>
               <Row label="Cost of Goods Sold (COGS)" val={report.total_cogs} underline={true} />
               <div className="mt-2">
                 <Row label="Gross Profit" val={report.gross_profit} bold={true} color="text-emerald-600 dark:text-emerald-400" />
               </div>
             </div>

             {/* Expenses */}
             <div className="mb-8">
               <h3 className="font-bold text-brand-600 dark:text-brand-400 uppercase tracking-wide mb-3 text-xs">Operational Expenses</h3>
               <Row label="Total Operational Expenses" val={report.total_operational_expenses} underline={true} />
               <p className="text-xs text-gray-400 mt-2 italic">* Capital/Asset expenses ({fmt.currency(report.total_asset_expenses)}) are excluded from P&L.</p>
             </div>

             {/* Net Profit */}
             <div className="pt-4 border-t-2 border-brand-500">
                <div className="flex justify-between items-center bg-gray-50 dark:bg-gray-800 p-4 rounded-xl">
                  <span className="text-xl font-bold text-gray-900 dark:text-white uppercase">Net Profit / Loss</span>
                  <span className={`text-2xl font-bold ${report.net_profit >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                    {fmt.currency(report.net_profit)}
                  </span>
                </div>
             </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
