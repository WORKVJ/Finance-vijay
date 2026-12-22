import { useState } from 'react'

/** Runs an async save, tracking busy state and the error message to show. */
export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function FormError({ error }) {
  if (!error) return null
  return (
    <p className="form-error" role="alert">
      {error}
    </p>
  )
}

/** A row of buttons that behaves like radio buttons. */
export function Segmented({ value, onChange, options, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {Object.entries(options).map(([key, text]) => (
        <button
          type="button"
          key={key}
          role="radio"
          aria-checked={value === key}
          className={value === key ? 'on' : ''}
          onClick={() => onChange(key)}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function AccountSelect({ accounts, value, onChange, emptyLabel = 'Not set' }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{emptyLabel}</option>
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  )
}

export function FormActions({ busy, saveLabel = 'Save', onDelete }) {
  return (
    <div className="form-actions">
      {onDelete && (
        <button type="button" className="btn danger-ghost" onClick={onDelete} disabled={busy}>
          Delete
        </button>
      )}
      <button type="submit" className="btn primary grow" disabled={busy}>
        {busy ? 'Saving…' : saveLabel}
      </button>
    </div>
  )
}
