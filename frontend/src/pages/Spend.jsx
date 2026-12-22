import { useMemo, useState } from 'react'
import { ExpenseForm } from '../components/ExpenseForm.jsx'
import { Icon } from '../components/Icon.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Empty, PageHeader, StatTile } from '../components/ui.jsx'
import { useApp, useResource } from '../context.js'
import { dayLabel, inr, monthLabel, monthOf, shiftMonth, todayISO } from '../format.js'
import { CategoryBudgets } from './Home.jsx'

export default function Spend() {
  const { summary: s, openExpense } = useApp()
  const thisMonth = monthOf(todayISO())
  const [month, setMonth] = useState(thisMonth)
  const [editing, setEditing] = useState(null)
  const { items, error } = useResource('expenses', { month })
  const isCurrent = month === thisMonth

  const { total, days, categories } = useMemo(() => {
    const list = items ?? []
    const byDay = new Map()
    const byCat = new Map()
    for (const e of list) {
      if (!byDay.has(e.spent_on)) byDay.set(e.spent_on, [])
      byDay.get(e.spent_on).push(e)
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
    }
    return {
      total: list.reduce((sum, e) => sum + e.amount, 0),
      days: [...byDay.entries()],
      // Past months have no budgets saved, so show what was spent.
      categories: [...byCat.entries()]
        .map(([category, spent]) => ({ category, spent, budget: 0 }))
        .sort((a, b) => b.spent - a.spent),
    }
  }, [items])

  const monthSwitch = (
    <div className="month-switch">
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">
        <Icon name="left" />
      </button>
      <strong>{monthLabel(month)}</strong>
      <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Next month">
        <Icon name="right" />
      </button>
    </div>
  )

  return (
    <div className="stack">
      <PageHeader
        title="Spending"
        subtitle="Everyday expenses, against the budget the app set for each category."
        actions={
          <button type="button" className="btn primary" onClick={openExpense}>
            <Icon name="plus" size={18} /> Add expense
          </button>
        }
      />
      {monthSwitch}

      {isCurrent && s ? (
        <div className="kpis three">
          <StatTile icon="wallet" tint="2" label="Budget this month" value={inr(s.spend_budget)} sub={`${inr(s.daily.base)} a day`} />
          <StatTile icon="receipt" tint="neutral" label="Spent" value={inr(s.spent_month)} sub={`Plan by today: ${inr(s.pace.planned_by_today)}`} />
          <StatTile
            icon="target"
            tint={s.remaining_month < 0 ? 'critical' : 'good'}
            label="Left"
            value={inr(s.remaining_month)}
            tone={s.remaining_month < 0 ? 'negative' : ''}
            sub={`${s.days_left} day${s.days_left === 1 ? '' : 's'} to go`}
          />
        </div>
      ) : (
        <div className="kpis three">
          <StatTile icon="receipt" tint="neutral" label="Spent" value={inr(total)} sub={`${items?.length ?? 0} expenses`} />
        </div>
      )}

      {error && <div className="alert danger">{error}</div>}

      <div className="grid-2 wide-left">
        <div className="stack">
          {items && days.length === 0 && (
            <section className="card">
              <Empty icon="wallet" title={`No expenses in ${monthLabel(month)}`}>
                Add what you spend each day: food, fuel, shopping. The app keeps your daily limit up to date.
              </Empty>
            </section>
          )}
          {days.map(([day, list]) => (
            <section key={day} className="card day">
              <div className="card-head">
                <h3>{dayLabel(day)}</h3>
                <span className="muted num">{inr(list.reduce((sum, e) => sum + e.amount, 0))}</span>
              </div>
              <ul className="list">
                {list.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="row tappable" onClick={() => setEditing(e)}>
                      <span className="expense-main">
                        <span className="tag">{e.category}</span>
                        <span>{e.note || <span className="muted">No note</span>}</span>
                      </span>
                      <strong className="num">{inr(e.amount)}</strong>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <section className="card">
          <div className="card-head">
            <h2>{isCurrent ? 'Category budgets' : 'By category'}</h2>
            {isCurrent && (
              <a href="#plan" className="link">
                Change split
              </a>
            )}
          </div>
          {isCurrent && s ? <CategoryBudgets categories={s.categories} /> : <CategoryBudgets categories={categories} plain />}
        </section>
      </div>

      <Sheet open={!!editing} title="Edit expense" onClose={() => setEditing(null)}>
        {editing && <ExpenseForm expense={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
