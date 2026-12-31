import { Debts } from '../components/Debts.jsx'
import { DueItem } from '../components/DueItem.jsx'
import { Icon } from '../components/Icon.jsx'
import { Meter, PageHeader, SegmentedBar, StatTile, toneFor } from '../components/ui.jsx'
import { PLAN_COLORS } from '../constants.js'
import { useApp } from '../context.js'
import { capitalize, daysAgo, greeting, inr, longDate, monthLabel, pct, shortDate } from '../format.js'

function TodayCard({ s, onAdd }) {
  const { limit_today: limit, remaining_today: remaining, base } = s.daily
  const tone = toneFor(s.spent_today, limit)
  const over = remaining < 0
  const status = { ok: 'On track', warning: 'Almost used up', critical: 'Over limit' }[tone]
  const icon = { ok: 'check', warning: 'clock', critical: 'alert' }[tone]

  return (
    <section className="card today hero">
      <div className="card-head">
        <h2>
          <Icon name="wallet" size={18} /> Today
        </h2>
        <span className={`status-pill ${tone}`}>
          <Icon name={icon} size={15} strokeWidth={2.2} /> {status}
        </span>
      </div>
      <div>
        <p className="eyebrow">{over ? 'Over today’s limit by' : 'You can still spend'}</p>
        <p className="hero-figure">{inr(Math.abs(remaining))}</p>
      </div>
      <Meter value={s.spent_today} max={limit} tone={tone} label={`Spent ${inr(s.spent_today)} of ${inr(limit)} today`} />
      <div className="hero-facts">
        <div>
          <span>Spent today</span>
          <strong>{inr(s.spent_today)}</strong>
        </div>
        <div>
          <span>Today’s limit</span>
          <strong>{inr(limit)}</strong>
        </div>
        <div>
          <span>Days left</span>
          <strong>{s.days_left}</strong>
        </div>
      </div>
      {Math.abs(limit - base) >= 1 && (
        <p className="muted small">
          {limit > base
            ? `Your plan is ${inr(base)} a day. Today’s limit is higher because you have spent less than planned this month.`
            : `Your plan is ${inr(base)} a day. Today’s limit is lower because you have spent more than planned this month.`}
        </p>
      )}
      {s.prorated && (
        <p className="note">
          <Icon name="info" size={16} />
          {monthLabel(s.month)} is counted from {shortDate(s.budget_start)}, the day you started, so this month’s spending
          budget is {inr(s.spend_budget)}.
        </p>
      )}
      <button type="button" className="btn on-hero large block mobile-only" onClick={onAdd}>
        <Icon name="plus" size={18} /> Add expense
      </button>
    </section>
  )
}

export const ALERT_ICON = { danger: 'alert', warn: 'clock', info: 'info' }

/** Everything that needs doing, most urgent first, each row opening the page that fixes it. */
function Attention({ alerts }) {
  if (!alerts.length) return null
  const order = { danger: 0, warn: 1, info: 2 }
  const sorted = [...alerts].sort((a, b) => order[a.level] - order[b.level])
  return (
    <section className="card">
      <div className="card-head">
        <h2>Needs attention</h2>
        <span className="tag">{alerts.length}</span>
      </div>
      <ul className="attention-list">
        {sorted.map((a) => (
          <li key={a.text}>
            <a className="attention-row" href={`#${a.target ?? 'home'}`}>
              <span className={`chip-icon sm ${a.level}`}>
                <Icon name={ALERT_ICON[a.level]} size={16} />
              </span>
              <span className="grow">{a.text}</span>
              <Icon name="right" size={16} />
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PlanSplit({ s }) {
  return (
    <SegmentedBar
      label="How your income is split"
      parts={[
        { name: 'EMIs & bills', value: s.fixed, color: PLAN_COLORS.fixed },
        { name: 'Spending', value: Math.max(0, s.spendable), color: PLAN_COLORS.spending },
        { name: 'Savings', value: s.savings.target, color: PLAN_COLORS.savings },
      ]}
    />
  )
}

function PlanCard({ s }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Your monthly plan</h2>
        <a href="#plan" className="link">
          Adjust
        </a>
      </div>
      <PlanSplit s={s} />
      <dl className="ledger compact">
        <div>
          <dt>Income</dt>
          <dd>{inr(s.income)}</dd>
        </div>
        <div>
          <dt>EMIs &amp; bills</dt>
          <dd>{inr(s.fixed)}</dd>
        </div>
        <div>
          <dt>Save</dt>
          <dd>{inr(s.savings.target)}</dd>
        </div>
        <div>
          <dt>Spend</dt>
          <dd>
            {inr(s.spendable)} <span className="muted">· {inr(s.daily.base)}/day · {inr(s.daily.weekly)}/week</span>
          </dd>
        </div>
      </dl>
    </section>
  )
}

function Dues({ s }) {
  const pending = s.dues.filter((d) => d.status !== 'paid')
  return (
    <section className="card">
      <div className="card-head">
        <h2>Payments this month</h2>
        <a href="#bills" className="link">
          All bills
        </a>
      </div>
      <Meter value={s.fixed_paid} max={s.fixed} tone="good" label={`${inr(s.fixed_paid)} of ${inr(s.fixed)} paid`} />
      <div className="meter-legend">
        <span>
          <strong>{inr(s.fixed_paid)}</strong> paid
        </span>
        <span className="muted">{inr(s.fixed_pending)} to go</span>
      </div>
      {pending.length === 0 ? (
        <p className="empty">{s.dues.length ? 'Every payment for this month is done.' : 'No EMIs or bills yet.'}</p>
      ) : (
        <ul className="list">
          {pending.map((d) => (
            <DueItem key={d.id} due={d} month={s.month} />
          ))}
        </ul>
      )}
    </section>
  )
}

function BankCheck({ needs }) {
  if (!needs.length) return null
  return (
    <section className="card">
      <div className="card-head">
        <h2>Bank balance check</h2>
        <a href="#accounts" className="link">
          Accounts
        </a>
      </div>
      <ul className="list">
        {needs.map((n) => (
          <li key={n.account_id} className="row block-row">
            <div>
              <strong>{n.account_name}</strong>
              <div className="muted small">
                {n.items.join(', ')} · from {shortDate(n.next_due)}
              </div>
              {n.balance === null ? (
                <a href="#accounts" className="badge neutral">
                  Add balance to check
                </a>
              ) : n.shortfall > 0 ? (
                <span className="badge critical">
                  <Icon name="alert" size={14} /> {inr(n.shortfall)} short
                </span>
              ) : (
                <span className="badge good">
                  <Icon name="check" size={14} /> Enough · balance {inr(n.balance)}
                  {n.balance_updated_on ? `, ${daysAgo(n.balance_updated_on)}` : ''}
                </span>
              )}
            </div>
            <span className="num strong">{inr(n.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Spent against budget per category. `plain` (past months, no budget) just compares amounts. */
export function CategoryBudgets({ categories, limit, plain = false }) {
  const rows = categories.filter((c) => c.budget > 0 || c.spent > 0)
  const shown = limit ? [...rows].sort((a, b) => b.spent - a.spent || b.budget - a.budget).slice(0, limit) : rows
  if (!shown.length) return <p className="empty">Nothing spent yet.</p>
  const largest = Math.max(...shown.map((c) => c.spent))
  return (
    <ul className="budget-list">
      {shown.map((c) => {
        const tone = plain ? 'ok' : toneFor(c.spent, c.budget)
        const label = plain ? `${c.category}: ${inr(c.spent)}` : `${c.category}: ${inr(c.spent)} of ${inr(c.budget)}`
        return (
          <li key={c.category}>
            <div className="budget-line">
              <span>{c.category}</span>
              <span className="num">
                <strong>{inr(c.spent)}</strong> {!plain && <span className="muted">of {inr(c.budget)}</span>}
              </span>
            </div>
            <Meter value={c.spent} max={plain ? largest : c.budget} tone={tone} label={label} />
            {tone === 'critical' && <span className="small status-text critical">Over by {inr(c.spent - c.budget)}</span>}
          </li>
        )
      })}
    </ul>
  )
}

export default function Home() {
  const { summary: s, user, openExpense } = useApp()
  if (!s) return <p className="empty">Loading…</p>

  return (
    <div className="stack">
      <PageHeader
        title={`${greeting()}${user.username ? `, ${capitalize(user.username)}` : ''}`}
        subtitle={`Here is where your money stands on ${longDate(s.date)}.`}
      />

      <div className="kpis">
        <StatTile icon="income" label="Monthly income" value={inr(s.income)} sub="From all sources" />
        <StatTile icon="calendar" tint="1" label="EMIs & bills" value={inr(s.fixed)} sub={`${pct(s.shares.fixed)} of income`} />
        <StatTile icon="piggy" tint="3" label="Save each month" value={inr(s.savings.target)} sub={s.savings.mode === 'auto' ? 'Set by the app' : 'Set by you'} />
        <StatTile icon="wallet" tint="2" label="Spend per day" value={inr(s.daily.base)} sub={`${inr(s.spendable)} a month`} />
      </div>

      <div className="grid-2">
        <div className="stack">
          <TodayCard s={s} onAdd={openExpense} />
          <div className="narrow-only">
            <Attention alerts={s.alerts} />
          </div>
          <Dues s={s} />
          <Debts debts={s.debts} />
          <BankCheck needs={s.account_needs} />
        </div>
        <div className="stack">
          <div className="wide-only">
            <Attention alerts={s.alerts} />
          </div>
          <PlanCard s={s} />
          <section className="card">
            <div className="card-head">
              <h2>Spending by category</h2>
              <a href="#spend" className="link">
                Details
              </a>
            </div>
            <CategoryBudgets categories={s.categories} limit={5} />
          </section>
        </div>
      </div>
    </div>
  )
}
