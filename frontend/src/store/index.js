import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const STORAGE_KEY = 'chem-erp-auth'

export const useAuthStore = create((set, get) => ({
  user: null,
  token: null,
  isHydrated: false,
  
  // Load auth from localStorage
  hydrate: () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        const { user, token } = parsed
        console.log('[Auth Store] Hydrated from localStorage:', { user: user?.email, hasToken: !!token })
        set({ user, token, isHydrated: true })
        return true
      }
    } catch (err) {
      console.error('[Auth Store] Hydration failed:', err)
    }
    console.log('[Auth Store] No stored auth found')
    set({ isHydrated: true })
    return false
  },
  
  // Save auth to localStorage
  setAuth: (user, token) => {
    console.log('[Auth Store] setAuth called:', { user: user?.email, hasToken: !!token })
    const authData = { user, token }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(authData))
    set({ user, token, isHydrated: true })
    console.log('[Auth Store] Auth saved and state updated')
  },
  
  // Clear auth from local storage and state
  logout: () => {
    console.log('[Auth Store] logout called')
    localStorage.removeItem(STORAGE_KEY)
    set({ user: null, token: null, isHydrated: true })
  },
}))

export const useThemeStore = create(
  persist(
    (set, get) => ({
      dark: false,
      toggleTheme: () => {
        const next = !get().dark
        set({ dark: next })
        if (next) document.documentElement.classList.add('dark')
        else document.documentElement.classList.remove('dark')
      },
      initTheme: () => {
        if (get().dark) document.documentElement.classList.add('dark')
      }
    }),
    { name: 'chem-erp-theme' }
  )
)
