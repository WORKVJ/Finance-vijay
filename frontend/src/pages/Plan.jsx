import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { AccountSelect, Field, FormActions, FormError, Segmented, useSubmit } from '../components/forms.jsx'
import { Icon } from '../components/Icon.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { Empty, Meter, PageHeader } from '../components/ui.jsx'
import { useApp, useResource } from '../context.js'
import { fullDate, inr, monthOf, monthsBetween, ordinal, pct, todayISO } from '../format.js'
import { PlanSplit } from './Home.jsx'

// Same rule as the server (backend/app/budget.py), used here only to preview changes.
function suggestSavings(income, fixed, percent) {
  const free = income - fixed
  if (free <= 0 || percent <= 0) return 0
  return Math.floor(Math.min((income * percent) / 100, free * 0.5) / 100) * 100
}

/* ---- The plan at a glance ------------------------------------------------ */

function PlanOverview({ s }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Your monthly plan</h2>
        <span className="tag">{s.savings.mode === 'auto' ? 'Savings set by the app' : 'Savings set by you'}</span>
      </div>
      <PlanSplit s={s} />
      <table className="plan-table">
        <tbody>
          <tr>
            <th scope="row">Income</th>
            <td className="num">{inr(s.income)}</td>
            <td className="num muted">100%</td>
          </tr>
          <tr>
            <th scope="row">EMIs &amp; bills</th>
            <td className="num">− {inr(s.fixed)}</td>
            <td className="num muted">{pct(s.shares.fixed)}</td>
          </tr>
          <tr>
            <th scope="row">Savings</th>
            <td className="num">− {inr(s.savings.target)}</td>
            <td className="num muted">{pct(s.shares.savings)}</td>
          </tr>
          <tr className="total">
            <th scope="row">Spending money</th>
            <td className="num">{inr(s.spendable)}</td>
            <td className="num muted">{pct(s.shares.spending)}</td>
          </tr>
        </tbody>
      </table>
      <div className="answer-grid">
        <div>
          <span className="stat-label">Save every month</span>
          <span className="answer">{inr(s.savings.target)}</span>
        </div>
        <div>
          <span className="stat-label">Spend per day</span>
          <span className="answer">{inr(s.daily.base)}</span>
        </div>
        <div>
          <span className="stat-label">Spend per week</span>
          <span className="answer">{inr(s.daily.weekly)}</span>
        </div>
      </div>
    </section>
  )
}

/* ---- Savings amount ------------------------------------------------------ */

function SavingsSetting() {
  const { summary: s, changed, notify } = useApp()
  const [form, setForm] = useState(null)
  const { busy, error, run } = useSubmit()

  useEffect(() => {
    api
      .getSettings()
      .then((st) => setForm({ ...st, savings_amount: String(st.savings_amount) }))
      .catch(() => setForm(null))
  }, [])

  if (!s || !form) return null

  const percent = Number(form.auto_savings_percent)
  const target = form.savings_mode === 'auto' ? suggestSavings(s.income, s.fixed, percent) : Number(form.savings_amount) || 0
  const daily = Math.max(0, s.free_money - target) / s.days_in_month
  const tooMuch = target > s.free_money

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      await api.saveSettings({
        savings_mode: form.savings_mode,
        savings_amount: Number(form.savings_amount) || 0,
        auto_savings_percent: percent,
      })
      await changed()
      notify('Savings plan saved')
    })
  }

  return (
    <section className="card">
      <h2>How much to save</h2>
      <p className="muted small">
        After EMIs and bills, <strong>{inr(s.free_money)}</strong> of your income is left each month. Choose how much
        of it goes to savings. The rest is your spending money.
      </p>
      <form className="form" onSubmit={submit}>
        <Segmented
          label="Who decides the savings amount"
          value={form.savings_mode}
          onChange={(v) => setForm({ ...form, savings_mode: v })}
          options={{ auto: 'App decides', manual: 'I decide' }}
        />
        {form.savings_mode === 'auto' ? (
          <Field
            label={`Save ${percent}% of income`}
            hint="The app never takes more than half of the money left after bills, so you can still live comfortably."
          >
            <input
              type="range"
              min="5"
              max="50"
              step="5"
              value={percent}
              onChange={(e) => setForm({ ...form, auto_savings_percent: Number(e.target.value) })}
            />
          </Field>
        ) : (
          <Field label="Amount to save every month (₹)">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={form.savings_amount}
              onChange={(e) => setForm({ ...form, savings_amount: e.target.value })}
            />
          </Field>
        )}
        <div className="preview">
          <div>
            <span className="stat-label">You save</span>
            <span className="stat-value">{inr(target)}</span>
          </div>
          <div>
            <span className="stat-label">You can spend</span>
            <span className="stat-value">{inr(daily)} a day</span>
          </div>
        </div>
        {tooMuch && <p className="form-error">That is more than the money left after your EMIs and bills.</p>}
        <FormError error={error} />
        <FormActions busy={busy} saveLabel="Save" />
      </form>
    </section>
  )
}

/* ---- Category budgets ---------------------------------------------------- */

function BudgetEditor({ s }) {
  const { changed, notify, version } = useApp()
  const [rows, setRows] = useState(null)
  const [newName, setNewName] = useState('')
  const { busy, error, run } = useSubmit()

  useEffect(() => {
    api
      .getBudgets()
      .then((shares) => setRows(shares.map((r) => ({ ...r, percent: String(r.percent) }))))
      .catch(() => setRows([]))
  }, [version])

  if (!rows) return null
  const total = rows.reduce((sum, r) => sum + (Number(r.percent) || 0), 0)
  const balanced = Math.abs(total - 100) <= 0.5
  const spendable = Math.max(0, s.spendable)

  const setPercent = (i, value) => setRows(rows.map((r, j) => (j === i ? { ...r, percent: value } : r)))
  const add = () => {
    const name = newName.trim()
    if (!name || rows.some((r) => r.category.toLowerCase() === name.toLowerCase())) return
    setRows([...rows, { category: name, percent: '0' }])
    setNewName('')
  }

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      await api.saveBudgets(rows.map((r) => ({ category: r.category, percent: Number(r.percent) || 0 })))
      await changed()
      notify('Category budgets saved')
    })
  }

  return (
    <section className="card">
      <h2>Spending budget by category</h2>
      <p className="muted small">
        Your spending money of <strong>{inr(spendable)}</strong> a month is split like this. Change the percentages to
        match how you live; the amounts update with your income and bills.
      </p>
      <form className="form" onSubmit={submit}>
        <div className="share-table" role="table" aria-label="Category budgets">
          <div className="share-row head" role="row">
            <span role="columnheader">Category</span>
            <span role="columnheader">Share</span>
            <span role="columnheader" className="num">Per month</span>
          </div>
          {rows.map((r, i) => (
            <div className="share-row" role="row" key={r.category}>
              <span role="cell">{r.category}</span>
              <span role="cell" className="share-input">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  step="any"
                  value={r.percent}
                  aria-label={`${r.category} percent`}
                  onChange={(e) => setPercent(i, e.target.value)}
                />
                %
              </span>
              <span role="cell" className="num">
                {inr((spendable * (Number(r.percent) || 0)) / 100)}
                <button
                  type="button"
                  className="icon-btn small"
                  aria-label={`Remove ${r.category}`}
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <Icon name="close" size={14} />
                </button>
              </span>
            </div>
          ))}
        </div>
        <div className="field-row align-end">
          <Field label="Add a category">
            <input value={newName} maxLength={40} onChange={(e) => setNewName(e.target.value)} placeholder="Rent, Kids, Pets…" />
          </Field>
          <button type="button" className="btn outline" onClick={add}>
            Add
          </button>
        </div>
        <p className={`share-total ${balanced ? 'ok' : 'bad'}`}>
          <Icon name={balanced ? 'check' : 'alert'} size={16} /> Total {Math.round(total * 10) / 10}%
          {!balanced && ` · must be 100% (${total > 100 ? 'remove' : 'add'} ${Math.abs(Math.round((100 - total) * 10) / 10)}%)`}
        </p>
        <FormError error={error} />
        <FormActions busy={busy || !balanced} saveLabel="Save budgets" />
      </form>
    </section>
  )
}

/* ---- Income -------------------------------------------------------------- */

function IncomeForm({ income, onDone }) {
  const { accounts, changed, notify } = useApp()
  const [form, setForm] = useState({
    name: income?.name ?? '',
    amount: income ? String(income.amount) : '',
    credit_day: income ? String(income.credit_day) : '1',
    account_id: income?.account_id ?? null,
    active: income?.active ?? true,
  })
  const { busy, error, run } = useSubmit()
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      const body = { ...form, amount: Number(form.amount), credit_day: Number(form.credit_day) }
      if (income) await api.update('incomes', income.id, body)
      else await api.create('incomes', body)
      await changed()
      notify(income ? 'Income updated' : 'Income added')
      onDone()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete "${income.name}"?`)) return
      await api.remove('incomes', income.id)
      await changed()
      notify('Income deleted')
      onDone()
    })

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Name">
        <input required maxLength={80} placeholder="Salary, freelance, rent received…" {...bind('name')} />
      </Field>
      <div className="field-row">
        <Field label="Amount per month (₹)">
          <input type="number" inputMode="decimal" min="1" step="any" required {...bind('amount')} />
        </Field>
        <Field label="Credited on day">
          <input type="number" inputMode="numeric" min="1" max="31" required {...bind('credit_day')} />
        </Field>
      </div>
      <Field label="Credited to">
        <AccountSelect accounts={accounts} value={form.account_id} onChange={(v) => setForm({ ...form, account_id: v })} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
        Active: count it in the monthly plan
      </label>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={income ? 'Save' : 'Add income'} onDelete={income ? remove : null} />
    </form>
  )
}

function Incomes() {
  const { accounts } = useApp()
  const { items, error } = useResource('incomes')
  const [editing, setEditing] = useState(null)
  const accountName = (id) => accounts.find((a) => a.id === id)?.name

  return (
    <section className="card">
      <div className="card-head">
        <h2>Income</h2>
        <button type="button" className="btn small outline" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> Income
        </button>
      </div>
      {error && <div className="alert danger">{error}</div>}
      {items?.length === 0 && <p className="empty">Add your salary to start planning.</p>}
      <ul className="list">
        {items?.map((i) => (
          <li key={i.id}>
            <button type="button" className="row tappable" onClick={() => setEditing(i)}>
              <span>
                <strong>{i.name}</strong>
                <span className="muted small block">
                  {i.active ? `${ordinal(i.credit_day)} of every month` : 'Paused'}
                  {accountName(i.account_id) ? ` · into ${accountName(i.account_id)}` : ''}
                </span>
              </span>
              <strong className="num">{inr(i.amount)}</strong>
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!editing} title={editing === 'new' ? 'New income' : 'Edit income'} onClose={() => setEditing(null)}>
        {editing && <IncomeForm income={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </section>
  )
}

/* ---- Savings goals ------------------------------------------------------- */

/** `goal` edits an existing goal; `preset` pre-fills a new one. */
function GoalForm({ goal, preset, onDone }) {
  const { changed, notify } = useApp()
  const start = goal ?? preset
  const [form, setForm] = useState({
    name: start?.name ?? '',
    target_amount: start ? String(start.target_amount) : '',
    saved_amount: start ? String(start.saved_amount) : '0',
    target_date: start?.target_date ?? '',
  })
  const { busy, error, run } = useSubmit()
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      const body = {
        ...form,
        target_amount: Number(form.target_amount),
        saved_amount: Number(form.saved_amount) || 0,
        target_date: form.target_date || null,
      }
      if (goal) await api.update('goals', goal.id, body)
      else await api.create('goals', body)
      await changed()
      notify(goal ? 'Goal updated' : 'Goal added')
      onDone()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete the goal "${goal.name}"?`)) return
      await api.remove('goals', goal.id)
      await changed()
      notify('Goal deleted')
      onDone()
    })

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Goal">
        <input required maxLength={80} placeholder="Emergency fund, new phone, trip…" {...bind('name')} />
      </Field>
      <div className="field-row">
        <Field label="Target (₹)">
          <input type="number" inputMode="decimal" min="1" step="any" required {...bind('target_amount')} />
        </Field>
        <Field label="Saved so far (₹)">
          <input type="number" inputMode="decimal" min="0" step="any" {...bind('saved_amount')} />
        </Field>
      </div>
      <Field label="Reach it by" hint="Optional">
        <input type="date" min={todayISO()} {...bind('target_date')} />
      </Field>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={goal ? 'Save' : 'Add goal'} onDelete={goal ? remove : null} />
    </form>
  )
}

function ContributeForm({ goal, onDone }) {
  const { changed, notify } = useApp()
  const [amount, setAmount] = useState('')
  const { busy, error, run } = useSubmit()

  const send = (sign) =>
    run(async () => {
      const value = Number(amount)
      if (!value || value <= 0) throw new Error('Enter an amount.')
      await api.contribute(goal.id, sign * value)
      await changed()
      notify(sign > 0 ? `Added ${inr(value)} to ${goal.name}` : `Took ${inr(value)} from ${goal.name}`)
      onDone()
    })

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        send(1)
      }}
    >
      <Field label="Amount (₹)">
        <input className="amount-input" type="number" inputMode="decimal" min="1" step="any" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <FormError error={error} />
      <div className="form-actions">
        <button type="button" className="btn ghost" disabled={busy} onClick={() => send(-1)}>
          Take out
        </button>
        <button type="submit" className="btn primary grow" disabled={busy}>
          Add to goal
        </button>
      </div>
    </form>
  )
}

function Goals({ s }) {
  const { items, error } = useResource('goals')
  const [editing, setEditing] = useState(null) // null | 'new' | goal | {preset}
  const [adding, setAdding] = useState(null)
  const hasEmergency = items?.some((g) => /emergency/i.test(g.name))

  return (
    <section className="card">
      <div className="card-head">
        <h2>Savings goals</h2>
        <button type="button" className="btn small outline" onClick={() => setEditing('new')}>
          <Icon name="plus" size={16} /> Goal
        </button>
      </div>
      {error && <div className="alert danger">{error}</div>}
      {items && !hasEmergency && s.emergency_fund_target > 0 && (
        <div className="note">
          <Icon name="shield" size={16} />
          <span>
            Recommended first goal: an emergency fund of <strong>{inr(s.emergency_fund_target)}</strong>, which is 3
            months of EMIs, bills and spending.{' '}
            <button
              type="button"
              className="link"
              onClick={() => setEditing({ preset: true, name: 'Emergency fund', target_amount: s.emergency_fund_target, saved_amount: 0 })}
            >
              Add it
            </button>
          </span>
        </div>
      )}
      {items?.length === 0 && <Empty icon="target" title="No goals yet">Set a goal and track every rupee you put towards it.</Empty>}
      <ul className="list">
        {items?.map((g) => {
          const share = Math.min(1, g.saved_amount / g.target_amount)
          const left = Math.max(0, g.target_amount - g.saved_amount)
          const monthsLeft = g.target_date ? monthsBetween(monthOf(todayISO()), monthOf(g.target_date)) : null
          return (
            <li key={g.id} className="goal">
              <div className="row">
                <button type="button" className="link-title" onClick={() => setEditing(g)}>
                  {g.name}
                </button>
                <span className="num">
                  <strong>{inr(g.saved_amount)}</strong> <span className="muted">of {inr(g.target_amount)}</span>
                </span>
              </div>
              <Meter value={g.saved_amount} max={g.target_amount} tone={share >= 1 ? 'good' : 'ok'} label={`${g.name}: ${pct(share)} saved`} />
              <div className="row">
                <span className="muted small">
                  {share >= 1
                    ? 'Goal reached'
                    : monthsLeft !== null && monthsLeft > 0
                      ? `Save ${inr(left / monthsLeft)} a month to reach it by ${fullDate(g.target_date)}`
                      : `${inr(left)} to go`}
                </span>
                <button type="button" className="btn small ghost" onClick={() => setAdding(g)}>
                  Add money
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      <Sheet open={!!editing} title={editing?.id ? 'Edit goal' : 'New goal'} onClose={() => setEditing(null)}>
        {editing && (
          <GoalForm goal={editing.id ? editing : null} preset={editing.preset ? editing : null} onDone={() => setEditing(null)} />
        )}
      </Sheet>
      <Sheet open={!!adding} title={adding ? adding.name : ''} onClose={() => setAdding(null)}>
        {adding && <ContributeForm goal={adding} onDone={() => setAdding(null)} />}
      </Sheet>
    </section>
  )
}

export default function Plan() {
  const { summary: s } = useApp()
  if (!s) return <p className="empty">Loading…</p>

  return (
    <div className="stack">
      <PageHeader title="Plan & savings" subtitle="How much to save, how much to spend, and where it goes. The app works it out; you can adjust it." />
      <div className="grid-2">
        <div className="stack">
          <PlanOverview s={s} />
          <SavingsSetting />
          <Incomes />
        </div>
        <div className="stack">
          <BudgetEditor s={s} />
          <Goals s={s} />
          <section className="card">
            <h2>How the daily limit works</h2>
            <p className="muted small">
              Spending money is divided by the days in the month to give your daily plan. Each day the app divides what is
              left by the days remaining. Spend less today and tomorrow’s limit goes up. Spend more and it goes down, so
              you still finish the month on plan and your savings stay safe.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
