import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { AccountSelect, Field, FormActions, FormError, useSubmit } from '../components/forms.jsx'
import { Icon } from '../components/Icon.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Empty, PageHeader, StatTile } from '../components/ui.jsx'
import { DOC_CATEGORIES } from '../constants.js'
import { useApp, useResource } from '../context.js'
import { fileSize, fullDate, todayISO } from '../format.js'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.doc,.docx,.xls,.xlsx'

function fileKind(doc) {
  if (doc.content_type === 'application/pdf') return 'PDF'
  if (doc.content_type.startsWith('image/')) return 'IMG'
  if (doc.content_type.includes('sheet') || doc.content_type.includes('excel')) return 'XLS'
  return 'DOC'
}

function expiryBadge(doc) {
  if (!doc.expires_on) return null
  const days = Math.round((new Date(doc.expires_on) - new Date(todayISO())) / 86400000)
  if (days < 0) return <span className="badge critical"><Icon name="alert" size={14} /> Expired {fullDate(doc.expires_on)}</span>
  if (days <= 30) return <span className="badge warning"><Icon name="clock" size={14} /> Expires in {days} day{days === 1 ? '' : 's'}</span>
  return <span className="badge neutral">Valid till {fullDate(doc.expires_on)}</span>
}

function DocumentForm({ doc, onDone }) {
  const { accounts, changed, notify, summary } = useApp()
  // 15 MB normally; Vercel only accepts 4 MB.
  const maxMb = summary?.server?.max_upload_mb ?? 15
  const bills = useResource('recurring')
  const [file, setFile] = useState(null)
  const [form, setForm] = useState({
    title: doc?.title ?? '',
    category: doc?.category ?? 'identity',
    expires_on: doc?.expires_on ?? '',
    account_id: doc?.account_id ?? null,
    recurring_id: doc?.recurring_id ?? null,
    note: doc?.note ?? '',
  })
  const { busy, error, run } = useSubmit()
  const bind = (key) => ({ value: form[key] ?? '', onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const pick = (e) => {
    const chosen = e.target.files?.[0] ?? null
    setFile(chosen)
    if (chosen && !form.title) setForm({ ...form, title: chosen.name.replace(/\.[^.]+$/, '') })
  }

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      if (doc) {
        await api.update('documents', doc.id, { ...form, expires_on: form.expires_on || null })
        notify('Document updated')
      } else {
        if (!file) throw new Error('Choose a file to upload.')
        if (file.size > maxMb * 1024 * 1024) throw new Error(`File is too big. The limit is ${maxMb} MB.`)
        const data = new FormData()
        data.append('file', file)
        for (const [key, value] of Object.entries(form)) if (value !== null && value !== '') data.append(key, value)
        await api.uploadDocument(data)
        notify('Document uploaded')
      }
      await changed()
      onDone()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete "${doc.title}"? The file is removed for good.`)) return
      await api.remove('documents', doc.id)
      await changed()
      notify('Document deleted')
      onDone()
    })

  return (
    <form className="form" onSubmit={submit}>
      {!doc && (
        <label className="dropzone">
          <input type="file" accept={ACCEPT} onChange={pick} required />
          <Icon name="upload" size={26} />
          {file ? (
            <span>
              <strong>{file.name}</strong>
              <span className="muted small block">{fileSize(file.size)} · tap to change</span>
            </span>
          ) : (
            <span>
              <strong>Choose a file or take a photo</strong>
              <span className="muted small block">PDF, JPG, PNG, HEIC, Word or Excel · up to {maxMb} MB</span>
            </span>
          )}
        </label>
      )}
      <Field label="Title">
        <input required={!!doc} maxLength={120} placeholder="Aadhaar card, Bike loan agreement…" {...bind('title')} />
      </Field>
      <div className="field-row">
        <Field label="Type">
          <select {...bind('category')}>
            {Object.entries(DOC_CATEGORIES).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Expires on" hint="For insurance, licence…">
          <input type="date" {...bind('expires_on')} />
        </Field>
      </div>
      <div className="field-row">
        <Field label="Bank account">
          <AccountSelect accounts={accounts} value={form.account_id} onChange={(v) => setForm({ ...form, account_id: v })} emptyLabel="None" />
        </Field>
        <Field label="EMI / bill">
          <select
            value={form.recurring_id ?? ''}
            onChange={(e) => setForm({ ...form, recurring_id: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">None</option>
            {(bills.items ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Note">
        <input maxLength={200} placeholder="Optional, like the policy number" {...bind('note')} />
      </Field>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={doc ? 'Save' : busy ? 'Uploading…' : 'Upload'} onDelete={doc ? remove : null} />
    </form>
  )
}

export default function Documents() {
  const { accounts } = useApp()
  const { items, error } = useResource('documents')
  const bills = useResource('recurring')
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null) // null | 'new' | doc

  const counts = useMemo(() => {
    const c = {}
    for (const d of items ?? []) c[d.category] = (c[d.category] ?? 0) + 1
    return c
  }, [items])
  const shown = (items ?? []).filter((d) => filter === 'all' || d.category === filter)
  const expiring = (items ?? []).filter((d) => d.expires_on && (new Date(d.expires_on) - new Date(todayISO())) / 86400000 <= 30).length
  const used = (items ?? []).reduce((sum, d) => sum + d.size, 0)
  const linkName = (d) =>
    [accounts.find((a) => a.id === d.account_id)?.name, bills.items?.find((b) => b.id === d.recurring_id)?.name].filter(Boolean).join(' · ')

  return (
    <div className="stack">
      <PageHeader
        title="Documents"
        subtitle="ID proofs, bank and loan papers, insurance and payslips: safe behind your login."
        actions={
          <button type="button" className="btn primary" onClick={() => setEditing('new')}>
            <Icon name="upload" size={18} /> Upload
          </button>
        }
      />
      <div className="kpis three">
        <StatTile icon="file" label="Documents" value={String(items?.length ?? 0)} />
        <StatTile icon="clock" tint="warning" label="Expiring within 30 days" value={String(expiring)} tone={expiring ? 'warning-text' : ''} />
        <StatTile icon="database" tint="neutral" label="Storage used" value={fileSize(used)} />
      </div>

      {items?.length > 0 && (
        <div className="chips" role="tablist" aria-label="Filter by type">
          <button type="button" className={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
            All · {items.length}
          </button>
          {Object.entries(DOC_CATEGORIES)
            .filter(([key]) => counts[key])
            .map(([key, label]) => (
              <button type="button" key={key} className={`chip ${filter === key ? 'on' : ''}`} onClick={() => setFilter(key)}>
                {label} · {counts[key]}
              </button>
            ))}
        </div>
      )}

      {error && <div className="alert danger">{error}</div>}

      <section className="card">
        {items?.length === 0 ? (
          <Empty
            icon="file"
            title="No documents yet"
            action={
              <button type="button" className="btn primary" onClick={() => setEditing('new')}>
                <Icon name="upload" size={18} /> Upload your first document
              </button>
            }
          >
            Keep Aadhaar, PAN, loan agreements, insurance policies and payslips here, ready when you need them.
          </Empty>
        ) : (
          <ul className="list">
            {shown.map((d) => (
              <li key={d.id} className="doc-row">
                <span className={`doc-icon ${fileKind(d).toLowerCase()}`}>{fileKind(d)}</span>
                <div className="doc-main">
                  <strong>{d.title}</strong>
                  <span className="muted small">
                    {DOC_CATEGORIES[d.category]} · {fileSize(d.size)} · added {fullDate(d.uploaded_at.slice(0, 10))}
                    {linkName(d) ? ` · ${linkName(d)}` : ''}
                  </span>
                  {expiryBadge(d)}
                </div>
                <div className="doc-actions">
                  <a className="btn small outline" href={api.documentUrl(d.id)} target="_blank" rel="noopener">
                    <Icon name="open" size={15} /> View
                  </a>
                  <a className="icon-btn" href={api.documentUrl(d.id, true)} aria-label={`Download ${d.title}`} title="Download">
                    <Icon name="download" size={18} />
                  </a>
                  <button type="button" className="icon-btn" onClick={() => setEditing(d)} aria-label={`Edit ${d.title}`} title="Edit">
                    <Icon name="edit" size={17} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="muted small privacy">
        <Icon name="shield" size={15} /> Files open only after you log in, and are never saved in the phone’s offline
        cache.
      </p>

      <Sheet open={!!editing} title={editing === 'new' ? 'Upload document' : 'Edit document'} onClose={() => setEditing(null)}>
        {editing && <DocumentForm doc={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
