import React, { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { useThemeStore, useAuthStore } from './store'

// Initialize theme
useThemeStore.getState().initTheme()

// Hydrate auth from localStorage
useAuthStore.getState().hydrate()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)
