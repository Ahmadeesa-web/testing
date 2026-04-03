import React, { useState, useRef, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  FiHome, FiPackage, FiTruck, FiUsers, FiShoppingCart,
  FiDollarSign, FiBarChart2, FiSettings, FiLogOut,
  FiSun, FiMoon, FiSearch, FiBell, FiMenu, FiX,
  FiDatabase, FiFileText, FiCreditCard
} from 'react-icons/fi'
import { GiChemicalDrop } from 'react-icons/gi'
import { useAuthStore, useThemeStore } from '../store'
import { searchApi } from '../api'

const navItems = [
  { label: 'Dashboard',  path: '/',            icon: FiHome, id: 'DASHBOARD' },
  { label: 'Inventory',  path: '/inventory',   icon: FiPackage, id: 'INVENTORY' },
  { label: 'Purchases',  path: '/purchases',   icon: FiShoppingCart, id: 'PURCHASES' },
  { label: 'Sales',      path: '/sales',       icon: FiDollarSign, id: 'SALES' },
  { label: 'Suppliers',  path: '/suppliers',   icon: FiTruck, id: 'PARTIES' },
  { label: 'Customers',  path: '/customers',   icon: FiUsers, id: 'PARTIES' },
  { label: 'Ledger',     path: '/ledger',      icon: FiCreditCard, id: 'FINANCE' },
  { label: 'Expenses',   path: '/expenses',    icon: FiFileText, id: 'FINANCE' },
  { label: 'P&L Report', path: '/profit-loss', icon: FiBarChart2, id: 'FINANCE' },
  { label: 'Reports',    path: '/reports',     icon: FiBarChart2, id: 'REPORTS' },
  { label: 'Backup',     path: '/backup',      icon: FiDatabase, id: 'BACKUP' },
  { label: 'Settings',   path: '/settings',    icon: FiSettings }, // settings is dynamically shown to admins
]

export default function Layout({ children }) {
  const { user, logout } = useAuthStore()
  const { dark, toggleTheme } = useThemeStore()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState(null)
  const [searching, setSearching] = useState(false)
  const searchRef = useRef()
  const searchTimeout = useRef()

  const handleSearch = (q) => {
    setSearchQuery(q)
    clearTimeout(searchTimeout.current)
    if (!q.trim()) { setSearchResults(null); return }
    searchTimeout.current = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await searchApi.global(q)
        setSearchResults(res.data)
      } catch {}
      setSearching(false)
    }, 300)
  }

  const handleLogout = () => { logout(); navigate('/login') }

  const isActive = (path) => path === '/' ? location.pathname === '/' : location.pathname.startsWith(path)

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 dark:bg-surface-dark">
      {/* ── Mobile overlay ── */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ── Sidebar ── */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50 w-64 flex flex-col
        bg-white dark:bg-gray-900 border-r border-surface-border dark:border-surface-border-dark
        transition-transform duration-300 lg:translate-x-0
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-surface-border dark:border-surface-border-dark">
          <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center">
            <GiChemicalDrop className="text-white text-lg" />
          </div>
          <div>
            <p className="font-bold text-gray-900 dark:text-white text-sm">ChemERP</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Chemical Management</p>
          </div>
          <button className="ml-auto lg:hidden text-gray-400" onClick={() => setSidebarOpen(false)}>
            <FiX size={18} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-0.5">
          {navItems.map(({ label, path, icon: Icon, id }) => {
            if (path === '/settings' && user?.role !== 'ADMIN') return null;
            if (id && user?.role !== 'ADMIN' && !(user?.permissions || []).includes(id)) return null;

            return (
              <Link
                key={path}
                to={path}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150
                  ${isActive(path)
                    ? 'bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400'
                    : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
                  }`}
              >
                <Icon size={17} className="flex-shrink-0" />
                {label}
                {isActive(path) && (
                  <motion.div layoutId="nav-indicator"
                    className="ml-auto w-1.5 h-1.5 rounded-full bg-brand-500" />
                )}
              </Link>
            )
          })}
        </nav>

        {/* User */}
        <div className="p-4 border-t border-surface-border dark:border-surface-border-dark">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-br from-brand-400 to-brand-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{user?.name || 'User'}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{user?.role || 'Guest'}</p>
            </div>
            <button onClick={handleLogout} className="text-gray-400 hover:text-red-500 transition-colors" title="Logout">
              <FiLogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* ── Main Content ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar */}
        <header className="flex-shrink-0 flex items-center gap-4 px-6 py-4 bg-white dark:bg-gray-900 border-b border-surface-border dark:border-surface-border-dark">
          <button className="lg:hidden text-gray-500" onClick={() => setSidebarOpen(true)}>
            <FiMenu size={20} />
          </button>

          {/* Global search */}
          <div className="relative flex-1 max-w-sm" ref={searchRef}>
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
            <input
              type="text"
              placeholder="Search chemicals, suppliers, invoices..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="input pl-9 py-2 text-sm"
            />
            <AnimatePresence>
              {searchResults && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="absolute top-full mt-2 w-full bg-white dark:bg-gray-800 rounded-xl border border-surface-border dark:border-surface-border-dark shadow-glass z-50 overflow-hidden"
                >
                  {['chemicals','suppliers','customers','invoices'].map(type => (
                    searchResults[type]?.length > 0 && (
                      <div key={type}>
                        <p className="px-3 py-1.5 text-xs font-semibold text-gray-400 uppercase bg-gray-50 dark:bg-gray-900">{type}</p>
                        {searchResults[type].map(r => (
                          <button key={r.id} className="w-full text-left px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm text-gray-700 dark:text-gray-200 transition-colors"
                            onClick={() => {
                              setSearchResults(null); setSearchQuery('')
                              navigate(type === 'chemicals' ? `/inventory` : type === 'invoices' ? `/sales` : `/${type}`)
                            }}>
                            {r.name}
                          </button>
                        ))}
                      </div>
                    )
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button onClick={toggleTheme}
              className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
              {dark ? <FiSun size={17} /> : <FiMoon size={17} />}
            </button>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto p-6">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
