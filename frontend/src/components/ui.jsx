import { useState } from 'react'
import { useApp } from '../context.js'
import { inr } from '../format.js'
import { Icon } from './Icon.jsx'

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

/** A KPI. `tint` colours the icon chip: 1-3 match the income split (bills, spending, savings). */
export function StatTile({ label, value, sub, tone, icon, tint = 'accent' }) {
  return (
    <div className="stat card">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {icon && (
          <span className={`chip-icon t-${tint}`}>
            <Icon name={icon} size={19} />
          </span>
        )}
      </div>
      <span className={`stat-value ${tone ?? ''}`}>{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  )
}

/** Meter colour for spending against a budget: on track, nearly used, over. */
export function toneFor(spent, budget) {
  if (spent > budget) return 'critical'
  if (budget > 0 && spent / budget >= 0.8) return 'warning'
  return 'ok'
}

export function Meter({ value, max, tone = 'ok', label }) {
  const share = max > 0 ? Math.min(1, value / max) : value > 0 ? 1 : 0
  return (
    <div
      className={`meter ${tone}`}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(Math.min(value, max))}
      title={label}
    >
      <span style={{ width: `${share * 100}%` }} />
    </div>
  )
}

/** One whole split into parts: a tall segmented bar with its share printed inside, plus a legend. */
export function SegmentedBar({ parts, label }) {
  const total = parts.reduce((sum, p) => sum + Math.max(0, p.value), 0)
  const visible = parts.filter((p) => p.value > 0)
  const describe = (p) => `${p.name}: ${inr(p.value)} (${Math.round((p.value / total) * 100)}%)`
  return (
    <figure className="segbar-figure">
      <div className="segbar" role="img" aria-label={`${label}. ${visible.map(describe).join(', ')}`}>
        {visible.map((p) => {
          const pct = (p.value / total) * 100
          return (
            <span key={p.name} className="seg" style={{ flexGrow: p.value, background: p.color }} title={describe(p)}>
              {pct >= 12 && `${Math.round(pct)}%`}
            </span>
          )
        })}
      </div>
      <figcaption className="legend">
        {parts.map((p) => (
          <span key={p.name} className="legend-item">
            <span className="swatch" style={{ background: p.color }} />
            {p.name}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}

export function Empty({ icon = 'info', title, children, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name={icon} size={22} />
      </span>
      <strong>{title}</strong>
      {children && <p className="muted small">{children}</p>}
      {action}
    </div>
  )
}

/** Writes text to the clipboard and says so. */
export function useCopy() {
  const { notify } = useApp()
  return async (text, what) => {
    try {
      await navigator.clipboard.writeText(text)
      notify(`${what} copied`)
    } catch {
      notify('Copying is not available here')
    }
  }
}

export function maskNumber(value) {
  if (!value) return ''
  return value.length <= 4 ? value : `•••• ${value.slice(-4)}`
}

/** A detail row that can stay hidden (account numbers) and be copied. */
export function DetailRow({ label, value, secret = false }) {
  const [shown, setShown] = useState(!secret)
  const copy = useCopy()
  if (!value) return null
  return (
    <div className="detail-row">
      <dt>{label}</dt>
      <dd>
        <span className="num">{shown ? value : maskNumber(value)}</span>
        <span className="detail-actions">
          {secret && (
            <button type="button" className="icon-btn small" onClick={() => setShown(!shown)} aria-label={shown ? `Hide ${label}` : `Show ${label}`}>
              <Icon name={shown ? 'eyeOff' : 'eye'} size={16} />
            </button>
          )}
          <button type="button" className="icon-btn small" onClick={() => copy(value, label)} aria-label={`Copy ${label}`}>
            <Icon name="copy" size={16} />
          </button>
        </span>
      </dd>
    </div>
  )
}
