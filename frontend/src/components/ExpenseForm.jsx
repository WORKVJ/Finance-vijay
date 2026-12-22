import { useState } from 'react'
import { api } from '../api.js'
import { EXPENSE_CATEGORIES } from '../constants.js'
import { useApp } from '../context.js'
import { inr, todayISO } from '../format.js'
import { AccountSelect, Field, FormActions, FormError, useSubmit } from './forms.jsx'

export function ExpenseForm({ expense, onDone }) {
  const { accounts, changed, notify } = useApp()
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [category, setCategory] = useState(expense?.category ?? 'Food')
  const [note, setNote] = useState(expense?.note ?? '')
  const [spentOn, setSpentOn] = useState(expense?.spent_on ?? todayISO())
  const [accountId, setAccountId] = useState(expense?.account_id ?? null)
  const { busy, error, run } = useSubmit()

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      const body = { amount: Number(amount), category, note, spent_on: spentOn, account_id: accountId }
      if (expense) await api.update('expenses', expense.id, body)
      else await api.create('expenses', body)
      const s = await changed()
      if (!expense && s && spentOn === s.date) {
        const left = s.daily.remaining_today
        notify(`Added ${inr(body.amount)}. ${left >= 0 ? `${inr(left)} left today` : `${inr(-left)} over today's limit`}`)
      } else {
        notify(expense ? 'Expense updated' : 'Expense added')
      }
      onDone?.()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm('Delete this expense?')) return
      await api.remove('expenses', expense.id)
      await changed()
      notify('Expense deleted')
      onDone?.()
    })

  // Keep a custom category (added on another device or in the API) selectable.
  const categories = EXPENSE_CATEGORIES.includes(category) ? EXPENSE_CATEGORIES : [...EXPENSE_CATEGORIES, category]

  return (
    <form onSubmit={submit} className="form">
      <Field label="Amount (₹)">
        <input
          className="amount-input"
          type="number"
          inputMode="decimal"
          min="1"
          step="any"
          required
          autoFocus={!expense}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
        />
      </Field>
      <div className="field">
        <span className="field-label">Category</span>
        <div className="chips">
          {categories.map((c) => (
            <button
              type="button"
              key={c}
              className={`chip ${c === category ? 'on' : ''}`}
              aria-pressed={c === category}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <Field label="Note">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lunch, petrol, groceries…" maxLength={200} />
      </Field>
      <div className="field-row">
        <Field label="Date">
          <input type="date" required value={spentOn} max={todayISO()} onChange={(e) => setSpentOn(e.target.value)} />
        </Field>
        {accounts.length > 0 && (
          <Field label="Paid from">
            <AccountSelect accounts={accounts} value={accountId} onChange={setAccountId} emptyLabel="Cash / other" />
          </Field>
        )}
      </div>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={expense ? 'Save' : 'Add expense'} onDelete={expense ? remove : null} />
    </form>
  )
}
