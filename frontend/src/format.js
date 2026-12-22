const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

export const inr = (n) => rupees.format(Math.round(Number(n) || 0))

const pad = (n) => String(n).padStart(2, '0')

export const localISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayISO = () => localISO(new Date())
export const monthOf = (iso) => iso.slice(0, 7)

const parseISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d || 1)
}

export function shiftMonth(month, delta) {
  const d = parseISO(month)
  d.setMonth(d.getMonth() + delta)
  return localISO(d).slice(0, 7)
}

export function monthsBetween(fromMonth, toMonth) {
  const [fy, fm] = fromMonth.split('-').map(Number)
  const [ty, tm] = toMonth.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

export const monthLabel = (month) =>
  parseISO(month).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

export const shortDate = (iso) =>
  parseISO(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })

export const fullDate = (iso) =>
  parseISO(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export const longDate = (iso) =>
  parseISO(iso).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

export function dayLabel(iso) {
  const today = todayISO()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (iso === today) return 'Today'
  if (iso === localISO(y)) return 'Yesterday'
  return parseISO(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}

export const pct = (share) => `${Math.round((share || 0) * 100)}%`

export function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function daysAgo(iso) {
  if (!iso) return null
  const days = Math.round((parseISO(todayISO()) - parseISO(iso)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

export function fileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : '')

export function ordinal(n) {
  const rem100 = n % 100
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`
}
