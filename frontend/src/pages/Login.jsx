import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { FiMail, FiLock, FiEye, FiEyeOff, FiLoader } from 'react-icons/fi'
import { GiChemicalDrop } from 'react-icons/gi'
import { authApi } from '../api'
import { useAuthStore } from '../store'
import toast from 'react-hot-toast'

export default function Login() {
  const navigate = useNavigate()
  const { setAuth } = useAuthStore()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPwd, setShowPwd] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    console.log('[Login] Submit - attempting login...')
    try {
      const res = await authApi.login(form)
      console.log('[Login] Success - token received:', res.data.access_token.substring(0, 40) + '...')
      console.log('[Login] User:', res.data.user.email)
      
      // setAuth will trigger Zustand persist to save to localStorage automatically
      console.log('[Login] Calling setAuth...')
      setAuth(res.data.user, res.data.access_token)
      console.log('[Login] setAuth complete - store state:', useAuthStore.getState())
      
      toast.success(`Welcome back, ${res.data.user.name}!`)
      
      console.log('[Login] Navigating to /')
      // Navigate to dashboard
      navigate('/')
    } catch (err) {
      const msg = err?.response?.data?.detail || "Login failed - Check credentials or server."
      toast.error(msg)
      console.error("[Login] Login failed:", err)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-brand-950 via-gray-900 to-gray-950">
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-1 flex-col items-center justify-center px-12 text-white">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <div className="w-20 h-20 bg-gradient-to-br from-brand-400 to-brand-600 rounded-3xl flex items-center justify-center mb-8 shadow-[0_0_60px_rgba(99,102,241,0.4)]">
            <GiChemicalDrop size={40} />
          </div>
          <h1 className="text-5xl font-bold mb-4">ChemERP</h1>
          <p className="text-xl text-gray-300 mb-10 max-w-sm leading-relaxed">
            Professional ERP for chemical businesses. Manage everything in one place.
          </p>
          <div className="space-y-4">
            {['📦 Inventory Management', '💰 Profit & Loss Tracking', '📊 Advanced Analytics', '🔒 Secure & Role-based Access'].map(f => (
              <div key={f} className="flex items-center gap-3 text-gray-300">
                <span className="text-lg">{f.split(' ')[0]}</span>
                <span>{f.split(' ').slice(1).join(' ')}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Right panel — login form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}
          className="w-full max-w-md"
        >
          <div className="bg-white dark:bg-gray-900 rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.3)] p-8">
            <div className="lg:hidden flex items-center gap-3 mb-8">
              <div className="w-10 h-10 bg-gradient-to-br from-brand-500 to-brand-700 rounded-xl flex items-center justify-center">
                <GiChemicalDrop className="text-white text-lg" />
              </div>
              <div>
                <p className="font-bold text-gray-900 dark:text-white">ChemERP</p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Welcome back</h2>
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-8">Sign in to your account to continue</p>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="label">Email Address</label>
                <div className="relative">
                  <FiMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                  <input
                    type="email" required
                    placeholder="admin@chemerp.com"
                    value={form.email}
                    onChange={e => setForm({ ...form, email: e.target.value })}
                    className="input pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <FiLock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                  <input
                    type={showPwd ? 'text' : 'password'} required
                    placeholder="••••••••"
                    value={form.password}
                    onChange={e => setForm({ ...form, password: e.target.value })}
                    className="input pl-10 pr-10"
                  />
                  <button type="button" tabIndex={-1}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    onClick={() => setShowPwd(!showPwd)}>
                    {showPwd ? <FiEyeOff size={15} /> : <FiEye size={15} />}
                  </button>
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-3 text-base mt-2">
                {loading ? <FiLoader className="animate-spin" size={18} /> : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-xl relative group">
              <p className="text-xs text-gray-500 dark:text-gray-400 font-medium mb-1 tracking-tight uppercase">Admin Credentials</p>
              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-600 dark:text-gray-300 font-mono">admin@chemerp.com / admin123</p>
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-gray-100 dark:border-gray-800 text-center">
              <button 
                type="button"
                onClick={() => {
                  localStorage.clear();
                  sessionStorage.clear();
                  window.location.reload();
                }}
                className="text-xs font-semibold text-gray-400 hover:text-brand-500 hover:underline transition-all duration-200"
              >
                Having trouble? Reset System Cache
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  )
}
