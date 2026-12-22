import { useState } from 'react'
import { DueItem, methodLine } from '../components/DueItem.jsx'
import { Icon } from '../components/Icon.jsx'
import { RecurringForm } from '../components/RecurringForm.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Empty, PageHeader, StatTile } from '../components/ui.jsx'
import { BILL_CATEGORIES } from '../constants.js'
import { useApp, useResource } from '../context.js'
import { inr, monthLabel, monthsBetween, ordinal, pct } from '../format.js'

function tenureText(item, month) {
  if (!item.end_month) return null
  const left = monthsBetween(month, item.end_month) + 1
  if (left <= 0) return `Ended ${monthLabel(item.end_month)}`
  return `${left} payment${left === 1 ? '' : 's'} left (${inr(left * item.amount)}) · ends ${monthLabel(item.end_month)}`
}

function notThisMonthReason(item, month) {
  if (!item.active) return 'Paused'
  if (item.start_month && item.start_month > month) return `Starts ${monthLabel(item.start_month)}`
  return `Ended ${monthLabel(item.end_month)}`
}

export default function Bills() {
  const { summary: s, accounts } = useApp()
  const { items, error } = useResource('recurring')
  const [editing, setEditing] = useState(null) // null | 'new' | item

  if (!s || !items) return error ? <div className="alert danger">{error}</div> : <p className="empty">Loading…</p>

  const dueById = new Map(s.dues.map((d) => [d.id, d]))
  const accountName = (id) => accounts.find((a) => a.id === id)?.name
  const thisMonth = items.filter((i) => dueById.has(i.id))
  const others = items.filter((i) => !dueById.has(i.id))

  return (
    <div className="stack">
      <PageHeader
        title="Bills & EMIs"
        subtitle="Fixed monthly payments: auto-debits, money you send to people, and bills you pay."
        actions={
          <button type="button" className="btn primary" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Add payment
          </button>
        }
      />
      <div className="kpis">
        <StatTile icon="calendar" tint="1" label="This month" value={inr(s.fixed)} sub={`${thisMonth.length} payment${thisMonth.length === 1 ? '' : 's'}`} />
        <StatTile icon="check" tint="good" label="Paid" value={inr(s.fixed_paid)} />
        <StatTile icon="clock" tint="warning" label="To pay" value={inr(s.fixed_pending)} />
        <StatTile icon="pie" tint="neutral" label="Share of income" value={pct(s.shares.fixed)} sub="Healthy: under 50%" tone={s.shares.fixed > 0.5 ? 'warning-text' : ''} />
      </div>

      {thisMonth.length > 0 && (
        <section className="card">
          <h2>{monthLabel(s.month)}</h2>
          <ul className="list">
            {thisMonth.map((item) => (
              <DueItem
                key={item.id}
                due={dueById.get(item.id)}
                month={s.month}
                detail={[`${BILL_CATEGORIES[item.category]} · ${ordinal(item.due_day)} of every month`, tenureText(item, s.month)]
                  .filter(Boolean)
                  .join(' · ')}
                onEdit={() => setEditing(item)}
              />
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section className="card">
          <h2>Paused or not this month</h2>
          <ul className="list">
            {others.map((item) => (
              <li key={item.id}>
                <button type="button" className="row tappable" onClick={() => setEditing(item)}>
                  <span>
                    <strong>{item.name}</strong>
                    <span className="muted small block">
                      {notThisMonthReason(item, s.month)} ·{' '}
                      {methodLine({ ...item, account_name: accountName(item.account_id) })}
                    </span>
                  </span>
                  <span className="num muted">{inr(item.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length === 0 && (
        <section className="card">
          <Empty icon="calendar" title="No EMIs or bills yet">
            Add each EMI, loan, rent or bill once. The app reminds you every month.
          </Empty>
        </section>
      )}

      <Sheet
        open={!!editing}
        title={editing === 'new' ? 'New monthly payment' : 'Edit payment'}
        onClose={() => setEditing(null)}
      >
        {editing && <RecurringForm item={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
