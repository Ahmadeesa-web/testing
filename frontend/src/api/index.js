import axios from 'axios'
import { useAuthStore } from '../store'

const api = axios.create({
  baseURL: '/api'
})

// Configure token manually
api.interceptors.request.use(config => {
  const token = useAuthStore.getState().token
  console.log(`[API Request] ${config.method.toUpperCase()} ${config.url}`, {
    hasToken: !!token,
    tokenPrefix: token ? token.substring(0, 20) + '...' : 'NO TOKEN'
  })
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  response => {
    console.log(`[API Response] ${response.config.method.toUpperCase()} ${response.config.url} - Status ${response.status}`)
    return response
  },
  error => {
    console.error('[API Error]', {
      url: error?.config?.url,
      method: error?.config?.method?.toUpperCase(),
      status: error?.response?.status,
      message: error?.response?.data?.detail || error.message,
      data: error?.response?.data
    })
    
    // Auto logout on token expiration / unauthorized
    if (error?.response?.status === 401) {
      console.error('[API 401 Error] Token unauthorized - logging out')
      useAuthStore.getState().logout()
      if (window.location.pathname !== '/login') {
         console.log('[API Redirect] Sending to /login')
         window.location.href = '/login'
      }
    }
    
    return Promise.reject(error)
  }
)

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  listUsers: () => api.get('/auth/users'),
  updateUser: (id, data) => api.put(`/auth/users/${id}`, data),
}

export const chemicalsApi = {
  list: (params) => api.get('/chemicals/', { params }),
  create: (data) => api.post('/chemicals/', data),
  update: (id, data) => api.put(`/chemicals/${id}`, data),
  delete: (id) => api.delete(`/chemicals/${id}`),
}

export const customersApi = {
  list: (params) => api.get('/customers/', { params }),
  create: (data) => api.post('/customers/', data),
  update: (id, data) => api.put(`/customers/${id}`, data),
  delete: (id) => api.delete(`/customers/${id}`),
}

export const suppliersApi = {
  list: (params) => api.get('/suppliers/', { params }),
  create: (data) => api.post('/suppliers/', data),
  update: (id, data) => api.put(`/suppliers/${id}`, data),
  delete: (id) => api.delete(`/suppliers/${id}`),
}

export const purchasesApi = {
  list: (params) => api.get('/purchases/', { params }),
  create: (data) => api.post('/purchases/', data),
  updatePayment: (id, data) => api.patch(`/purchases/${id}`, data),
  delete: (id) => api.delete(`/purchases/${id}`),
}

export const salesApi = {
  list: (params) => api.get('/sales/', { params }),
  create: (data) => api.post('/sales/', data),
  updatePayment: (id, data) => api.patch(`/sales/${id}`, data),
  delete: (id) => api.delete(`/sales/${id}`),
  downloadInvoice: (id) => api.get(`/sales/${id}/invoice/pdf`, { responseType: 'blob' }),
}

export const financeApi = {
  dashboard: () => api.get('/finance/dashboard'),
  monthlyChart: (year) => api.get('/finance/charts/monthly', { params: { year } }),
  
  profitLoss: (params) => api.get('/finance/profit-loss', { params }),
  balanceSheet: (params) => api.get('/finance/balance-sheet', { params }),
  ownersEquity: (params) => api.get('/finance/owners-equity', { params }),
  
  supplierLedger: (id, params) => api.get(`/finance/ledger/supplier/${id}`, { params }),
  customerLedger: (id, params) => api.get(`/finance/ledger/customer/${id}`, { params }),
  
  recordSupplierPayment: (data) => api.post('/finance/payments/supplier', data),
  recordCustomerPayment: (data) => api.post('/finance/payments/customer', data),
  
  listCategories: () => api.get('/finance/expense-categories'),
  createCategory: (data) => api.post('/finance/expense-categories', data),
  deleteCategory: (id) => api.delete(`/finance/expense-categories/${id}`),
  
  listExpenses: (params) => api.get('/finance/expenses', { params }),
  createExpense: (data) => api.post('/finance/expenses', data),
  deleteExpense: (id) => api.delete(`/finance/expenses/${id}`),

  listEquityTransactions: () => api.get('/finance/equity-transactions'),
  createEquityTransaction: (data) => api.post('/finance/equity-transactions', data),
  deleteEquityTransaction: (id) => api.delete(`/finance/equity-transactions/${id}`),
}

export const exportApi = {
  inventory: () => api.get('/export/inventory', { responseType: 'blob' }),
  sales: (from, to) => api.get('/export/sales', { params: { from_date: from, to_date: to }, responseType: 'blob' }),
  purchases: (from, to) => api.get('/export/purchases', { params: { from_date: from, to_date: to }, responseType: 'blob' }),
  ledger: (type, id, from, to) => api.get(`/export/ledger/${type}/${id}`, { params: { from_date: from, to_date: to }, responseType: 'blob' }),
  incomeStatement: (from, to) => api.get('/export/income-statement', { params: { from_date: from, to_date: to }, responseType: 'blob' }),
  balanceSheet: (asOf) => api.get('/export/balance-sheet', { params: { as_of: asOf }, responseType: 'blob' }),
  expenses: (params) => api.get('/export/expenses', { params, responseType: 'blob' }),
  ownersEquity: (from, to) => api.get('/export/owners-equity', { params: { from_date: from, to_date: to }, responseType: 'blob' }),
  equityHistory: () => api.get('/export/equity-transactions', { responseType: 'blob' }),
}

export const backupApi = {
  list: () => api.get('/backup/list'),
  create: (data) => api.post('/backup/create', data),
  restore: (filename) => api.post(`/backup/restore/${filename}`),
  download: (filename) => api.get(`/backup/download/${filename}`, { responseType: 'blob' }),
  delete: (filename) => api.delete(`/backup/${filename}`),
  resetSoftware: (data) => api.post('/backup/reset-software', data),
}

export const searchApi = {
  global: (q) => api.get('/search/global', { params: { q } }),
}

export const settingsApi = {
  getCompany: () => api.get('/settings/company'),
  updateCompany: (data) => api.post('/settings/company', data),
  uploadLogo: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/settings/logo', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  deleteLogo: () => api.delete('/settings/logo'),
}

export default api
