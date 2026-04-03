export const fmt = {
  currency: (n) =>
    new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 0 }).format(n ?? 0),
  number: (n) => new Intl.NumberFormat().format(n ?? 0),
  date: (d) => {
    if (!d) return '—'
    return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  },
  percent: (n) => `${(n ?? 0).toFixed(1)}%`,
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ')
}

export const HAZARD_COLORS = {
  FLAMMABLE: 'badge-red',
  CORROSIVE: 'badge-yellow',
  TOXIC: 'badge-purple',
  OXIDIZING: 'badge-blue',
  EXPLOSIVE: 'badge-red',
  NONE: 'badge-blue',
}

export const PAYMENT_STATUS_COLORS = {
  PAID: 'badge-green',
  UNPAID: 'badge-red',
  PARTIAL: 'badge-yellow',
}
