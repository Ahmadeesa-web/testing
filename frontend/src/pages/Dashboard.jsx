import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { FiTrendingUp, FiTrendingDown, FiPackage, FiShoppingCart, FiDollarSign, FiAlertTriangle, FiLoader } from 'react-icons/fi'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from 'recharts'
import { financeApi } from '../api'
import { fmt } from '../utils'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function StatCard({ icon: Icon, label, value, sub, color, trend }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="stat-card">
      <div className={`stat-icon ${color}`}>
        <Icon size={22} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-0.5">{label}</p>
        <p className="text-xl font-bold text-gray-900 dark:text-white truncate">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
      {trend !== undefined && (
        <div className={`flex items-center gap-1 text-xs font-semibold ${trend >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
          {trend >= 0 ? <FiTrendingUp size={14} /> : <FiTrendingDown size={14} />}
        </div>
      )}
    </motion.div>
  )
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [chart, setChart] = useState([])
  const [loading, setLoading] = useState(true)
  const year = new Date().getFullYear()

  useEffect(() => {
    const fetchData = async () => {
      // Small safety delay to ensure store persistence on first login
      await new Promise(r => setTimeout(r, 150))
      
      setLoading(true)
      try {
        const [ds, cs] = await Promise.all([financeApi.dashboard(), financeApi.monthlyChart(year)])
        setStats(ds.data)
        setChart(cs.data.map(d => ({ ...d, month: MONTHS[d.month - 1] })))
      } catch (err) {
        console.error("Dashboard load error:", err)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <FiLoader className="animate-spin text-brand-500" size={32} />
    </div>
  )

  const profit = stats?.net_profit ?? 0
  const isProfitable = profit >= 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Real-time overview of your chemical business</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard icon={FiDollarSign} label="Total Sales" value={fmt.currency(stats?.total_sales)} color="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" />
        <StatCard icon={FiShoppingCart} label="Total Purchases" value={fmt.currency(stats?.total_purchases)} color="bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" />
        <StatCard icon={FiPackage} label="Stock Value" value={fmt.currency(stats?.total_stock_value)} color="bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400" />
        <StatCard
          icon={isProfitable ? FiTrendingUp : FiTrendingDown}
          label="Net Profit"
          value={fmt.currency(profit)}
          color={isProfitable ? "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"}
        />
      </div>

      {/* Second row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard icon={FiAlertTriangle} label="Low Stock Items" value={stats?.low_stock_count ?? 0} color="bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" sub="Items below threshold" />
        <StatCard icon={FiAlertTriangle} label="Expiry Alerts" value={stats?.expiry_alerts_count ?? 0} color="bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400" sub="Within 30 days" />
        <StatCard icon={FiDollarSign} label="Receivables" value={fmt.currency(stats?.unpaid_sales ?? 0)} color="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" sub="To receive from customers" />
        <StatCard icon={FiDollarSign} label="Payables" value={fmt.currency(stats?.unpaid_purchases ?? 0)} color="bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400" sub="To pay to suppliers" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Monthly Sales vs Purchases */}
        <div className="card p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Monthly Sales vs Purchases ({year})</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chart} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" strokeOpacity={0.5} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={(v) => fmt.currency(v)} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="sales" name="Sales" fill="#6366f1" radius={[4,4,0,0]} />
              <Bar dataKey="purchases" name="Purchases" fill="#818cf8" radius={[4,4,0,0]} opacity={0.7} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Monthly Expenses */}
        <div className="card p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Monthly Expenses ({year})</h3>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={chart} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" strokeOpacity={0.5} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={(v) => fmt.currency(v)} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#f43f5e" fill="url(#expGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Alerts */}
      {(stats?.low_stock_count > 0 || stats?.expiry_alerts_count > 0) && (
        <div className="card p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-3">⚠️ Active Alerts</h3>
          <div className="space-y-2">
            {stats.low_stock_count > 0 && (
              <div className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl border border-amber-200 dark:border-amber-800">
                <FiAlertTriangle className="text-amber-600" size={18} />
                <p className="text-sm text-amber-800 dark:text-amber-300">
                  <strong>{stats.low_stock_count}</strong> chemical(s) are below their low-stock threshold. Restock needed.
                </p>
              </div>
            )}
            {stats.expiry_alerts_count > 0 && (
              <div className="flex items-center gap-3 p-3 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
                <FiAlertTriangle className="text-red-600" size={18} />
                <p className="text-sm text-red-800 dark:text-red-300">
                  <strong>{stats.expiry_alerts_count}</strong> chemical(s) expire within 30 days.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
