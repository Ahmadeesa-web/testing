import React, { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { useAuthStore } from './store'
import Layout from './components/Layout'

// Pages (lazy loaded)
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import Purchases from './pages/Purchases'
import Sales from './pages/Sales'
import Suppliers from './pages/Suppliers'
import Customers from './pages/Customers'
import Ledger from './pages/Ledger'
import Expenses from './pages/Expenses'
import ProfitLoss from './pages/ProfitLoss'
import Reports from './pages/Reports'
import Backup from './pages/Backup'
import Settings from './pages/Settings'

function PrivateRoute({ children }) {
  const { token, isHydrated } = useAuthStore()
  
  console.log('[PrivateRoute] Render check -', { token: !!token, isHydrated })
  
  if (!isHydrated) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-900">
        <div className="text-white animate-pulse">Initializing app...</div>
      </div>
    )
  }
  
  if (!token) {
    console.log('[PrivateRoute] No token - redirecting to login')
    return <Navigate to="/login" replace />
  }
  
  console.log('[PrivateRoute] Token exists - rendering protected content')
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          className: 'dark:bg-gray-800 dark:text-white text-sm',
          duration: 3000,
          style: { borderRadius: '12px', fontFamily: 'Inter, sans-serif' },
        }}
      />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/*" element={
          <PrivateRoute>
            <Layout>
              <Routes>
                <Route path="/"            element={<Dashboard />} />
                <Route path="/inventory"   element={<Inventory />} />
                <Route path="/purchases"   element={<Purchases />} />
                <Route path="/sales"       element={<Sales />} />
                <Route path="/suppliers"   element={<Suppliers />} />
                <Route path="/customers"   element={<Customers />} />
                <Route path="/ledger"      element={<Ledger />} />
                <Route path="/expenses"    element={<Expenses />} />
                <Route path="/profit-loss" element={<ProfitLoss />} />
                <Route path="/reports"     element={<Reports />} />
                <Route path="/backup"      element={<Backup />} />
                <Route path="/settings"    element={<Settings />} />
              </Routes>
            </Layout>
          </PrivateRoute>
        } />
      </Routes>
    </BrowserRouter>
  )
}
