import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Debts } from '../components/Debts.jsx'
import { DueItem, methodLine } from '../components/DueItem.jsx'
import { Icon } from '../components/Icon.jsx'
import { RecurringForm } from '../components/RecurringForm.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Empty, PageHeader, StatTile } from '../components/ui.jsx'
import { BILL_CATEGORIES } from '../constants.js'
import { useApp, useResource } from '../context.js'
import { inr, monthLabel, monthsBetween, ordinal, pct, shiftMonth } from '../format.js'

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

/** The last day of a month, as YYYY-MM-DD. */
function monthEnd(month) {
  const [y, m] = month.split('-').map(Number)
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

/**
 * The plan for another month. Past months are seen from their last day (so
 * unpaid ones show as overdue); future months simply list what will be due.
 */
function useMonthSummary(month, current, version) {
  const [other, setOther] = useState(null)
  useEffect(() => {
    if (!month || month === current?.month) return
    let live = true
    setOther(null)
    const future = month > current.month
    api
      .summary(future ? `${month}-01` : monthEnd(month))
      .then((res) => {
        if (!live) return
        if (future) res.dues = res.dues.map((d) => (d.status === 'paid' ? d : { ...d, status: 'upcoming' }))
        setOther(res)
      })
      .catch(() => live && setOther(undefined))
    return () => {
      live = false
    }
  }, [month, current?.month, version])
  return month === current?.month ? current : other
}

export default function Bills() {
  const { summary: current, accounts, version } = useApp()
  const { items, error } = useResource('recurring')
  const [editing, setEditing] = useState(null) // null | 'new' | item
  const [month, setMonth] = useState(null)
  const viewMonth = month ?? current?.month
  const s = useMonthSummary(viewMonth, current, version)

  if (!current || !items) return error ? <div className="alert danger">{error}</div> : <p className="empty">Loading…</p>
  const isCurrent = viewMonth === current.month
  const monthSwitch = (
    <div className="month-switch">
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(viewMonth, -1))} aria-label="Previous month">
        <Icon name="left" />
      </button>
      <strong>{monthLabel(viewMonth)}</strong>
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(viewMonth, 1))} aria-label="Next month">
        <Icon name="right" />
      </button>
    </div>
  )
  if (!s) {
    return (
      <div className="stack">
        {monthSwitch}
        <p className="empty">{s === undefined ? 'Could not load that month.' : 'Loading…'}</p>
      </div>
    )
  }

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
      <div className="row">
        {monthSwitch}
        {!isCurrent && (
          <button type="button" className="link nowrap" onClick={() => setMonth(null)}>
            Back to this month
          </button>
        )}
      </div>
      <div className="kpis">
        <StatTile icon="calendar" tint="1" label={isCurrent ? 'This month' : `Total for ${monthLabel(viewMonth).split(' ')[0]}`} value={inr(s.fixed)} sub={`${thisMonth.length} payment${thisMonth.length === 1 ? '' : 's'}`} />
        <StatTile icon="check" tint="good" label="Paid" value={inr(s.fixed_paid)} />
        <StatTile icon="clock" tint="warning" label="To pay" value={inr(s.fixed_pending)} />
        <StatTile
          icon="pie"
          tint="neutral"
          label="Share of income"
          value={pct(s.shares.fixed)}
          sub={s.fixed > s.income ? `${inr(s.fixed - s.income)} more than income` : 'Healthy: under 50%'}
          tone={s.shares.fixed > 0.5 ? 'warning-text' : ''}
        />
      </div>

      {isCurrent && <Debts debts={s.debts} link={false} />}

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
