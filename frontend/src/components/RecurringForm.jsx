import { useState } from 'react'
import { api } from '../api.js'
import { BILL_CATEGORIES, PAY_METHODS } from '../constants.js'
import { useApp } from '../context.js'
import { AccountSelect, Field, FormActions, FormError, Segmented, useSubmit } from './forms.jsx'

const EMPTY = {
  name: '',
  amount: '',
  due_day: '',
  category: 'emi',
  method: 'auto_debit',
  account_id: null,
  payee: '',
  start_month: '',
  end_month: '',
  active: true,
  note: '',
}

export function RecurringForm({ item, onDone }) {
  const { accounts, changed, notify } = useApp()
  const [form, setForm] = useState(() =>
    item ? { ...EMPTY, ...item, amount: String(item.amount), due_day: String(item.due_day) } : EMPTY,
  )
  const { busy, error, run } = useSubmit()
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }))
  const setFromInput = (key) => (e) => set(key)(e.target.value)

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      const body = {
        ...form,
        amount: Number(form.amount),
        due_day: Number(form.due_day),
        payee: form.method === 'send_to_person' ? form.payee : null,
      }
      delete body.id
      if (item) await api.update('recurring', item.id, body)
      else await api.create('recurring', body)
      await changed()
      notify(item ? `${body.name} updated` : `${body.name} added`)
      onDone()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete "${item.name}" and its payment history?`)) return
      await api.remove('recurring', item.id)
      await changed()
      notify(`${item.name} deleted`)
      onDone()
    })

  return (
    <form onSubmit={submit} className="form">
      <Field label="Name">
        <input required maxLength={80} value={form.name} onChange={setFromInput('name')} placeholder="Bike EMI, Rent, Netflix…" />
      </Field>
      <div className="field-row">
        <Field label="Amount (₹)">
          <input type="number" inputMode="decimal" min="1" step="any" required value={form.amount} onChange={setFromInput('amount')} />
        </Field>
        <Field label="Due day" hint="Day of every month">
          <input type="number" inputMode="numeric" min="1" max="31" required value={form.due_day} onChange={setFromInput('due_day')} placeholder="5" />
        </Field>
      </div>
      <Field label="Type">
        <select value={form.category} onChange={setFromInput('category')}>
          {Object.entries(BILL_CATEGORIES).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <div className="field">
        <span className="field-label">How is it paid?</span>
        <Segmented label="How is it paid?" value={form.method} onChange={set('method')} options={PAY_METHODS} />
      </div>
      {form.method === 'send_to_person' && (
        <Field label="Send to">
          <input required maxLength={80} value={form.payee ?? ''} onChange={setFromInput('payee')} placeholder="Person's name" />
        </Field>
      )}
      <Field label={form.method === 'auto_debit' ? 'Debited from' : 'Paid from'}>
        <AccountSelect accounts={accounts} value={form.account_id} onChange={set('account_id')} />
      </Field>
      <div className="field-row">
        <Field label="First month" hint="Optional">
          <input type="month" value={form.start_month ?? ''} onChange={setFromInput('start_month')} />
        </Field>
        <Field label="Last month" hint="When the EMI ends">
          <input type="month" value={form.end_month ?? ''} onChange={setFromInput('end_month')} />
        </Field>
      </div>
      <Field label="Note">
        <input maxLength={200} value={form.note ?? ''} onChange={setFromInput('note')} placeholder="Optional" />
      </Field>
      <label className="check">
        <input type="checkbox" checked={form.active} onChange={(e) => set('active')(e.target.checked)} />
        Active: count it in this month's plan
      </label>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={item ? 'Save' : 'Add payment'} onDelete={item ? remove : null} />
    </form>
  )
}
