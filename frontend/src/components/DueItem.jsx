import { useState } from 'react'
import { api } from '../api.js'
import { useApp } from '../context.js'
import { inr, shortDate, todayISO } from '../format.js'
import { Icon } from './Icon.jsx'

const DONE_WORD = { auto_debit: 'debited', send_to_person: 'sent', pay_manually: 'paid' }
const ACTION = { auto_debit: 'Debited', send_to_person: 'Sent', pay_manually: 'Paid' }
const METHOD_ICON = { auto_debit: 'bank', send_to_person: 'send', pay_manually: 'wallet' }

export function methodLine(item) {
  const account = item.account_name
  if (item.method === 'auto_debit') return `Auto-debit${account ? ` from ${account}` : ''}`
  if (item.method === 'send_to_person') return `Send to ${item.payee}${account ? ` from ${account}` : ''}`
  return `Pay yourself${account ? ` from ${account}` : ''}`
}

export function StatusBadge({ due }) {
  const { status } = due
  if (status === 'paid') {
    return (
      <span className="badge good">
        <Icon name="check" size={14} /> {ACTION[due.method]} {shortDate(due.paid_on)}
      </span>
    )
  }
  if (status === 'confirm') {
    return (
      <span className="badge info">
        <Icon name="info" size={14} /> Was due {shortDate(due.due_date)} · confirm debit
      </span>
    )
  }
  if (status === 'overdue') {
    return (
      <span className="badge critical">
        <Icon name="alert" size={14} /> Overdue · {shortDate(due.due_date)}
      </span>
    )
  }
  if (status === 'due_today') {
    return (
      <span className="badge warning">
        <Icon name="clock" size={14} /> Due today
      </span>
    )
  }
  if (status === 'due_soon') {
    return (
      <span className="badge warning">
        <Icon name="clock" size={14} /> In {due.days_until} day{due.days_until === 1 ? '' : 's'} · {shortDate(due.due_date)}
      </span>
    )
  }
  return <span className="badge neutral">Due {shortDate(due.due_date)}</span>
}

/** One fixed payment for this month, with a button to mark it done (or undo). */
export function DueItem({ due, month, detail, onEdit }) {
  const { changed, notify } = useApp()
  const [busy, setBusy] = useState(false)
  const paid = due.status === 'paid'

  const toggle = async () => {
    setBusy(true)
    try {
      if (paid) {
        await api.unmarkPaid(due.id, month)
        notify(`${due.name}: marked as not ${DONE_WORD[due.method]}`)
      } else {
        await api.markPaid(due.id, { month, paid_on: todayISO() })
        notify(`${due.name}: marked as ${DONE_WORD[due.method]}`)
      }
      await changed()
    } catch (e) {
      notify(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className={`due ${paid ? 'is-paid' : ''}`}>
      <span className={`chip-icon due-icon ${paid ? 't-good' : 't-neutral'}`}>
        <Icon name={paid ? 'check' : METHOD_ICON[due.method] ?? 'calendar'} size={18} />
      </span>
      <div className="due-main">
        <div className="due-title">
          <strong>{due.name}</strong>
          {onEdit && (
            <button type="button" className="icon-btn small" onClick={onEdit} aria-label={`Edit ${due.name}`}>
              <Icon name="edit" size={16} />
            </button>
          )}
        </div>
        <div className="muted small">{methodLine(due)}</div>
        {detail && <div className="muted small">{detail}</div>}
        <StatusBadge due={due} />
      </div>
      <div className="due-side">
        <strong className="num">{inr(due.amount)}</strong>
        <button
          type="button"
          className={`btn small ${paid ? 'ghost' : 'outline'}`}
          disabled={busy}
          onClick={toggle}
        >
          {paid ? 'Undo' : `Mark ${DONE_WORD[due.method]}`}
        </button>
      </div>
    </li>
  )
}
