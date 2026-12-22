import { useState } from 'react'
import { api } from '../api.js'
import { ACCOUNT_KINDS, ACCOUNT_TYPES } from '../constants.js'
import { useApp } from '../context.js'
import { todayISO } from '../format.js'
import { Field, FormActions, FormError, useSubmit } from './forms.jsx'
import { Icon } from './Icon.jsx'

const FIELDS = ['name', 'kind', 'bank_name', 'holder_name', 'account_number', 'ifsc', 'branch', 'account_type', 'upi_id', 'balance', 'note']

export function AccountForm({ account, onDone }) {
  const { changed, notify } = useApp()
  const [form, setForm] = useState(() => {
    const start = { kind: 'bank', account_type: 'savings' }
    for (const key of FIELDS) start[key] = account?.[key] ?? start[key] ?? ''
    start.balance = account?.balance ?? ''
    return start
  })
  const { busy, error, run } = useSubmit()
  const bind = (key) => ({ value: form[key] ?? '', onChange: (e) => setForm({ ...form, [key]: e.target.value }) })
  const isBank = form.kind === 'bank'
  const isCard = form.kind === 'card'

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      const balance = form.balance === '' ? null : Number(form.balance)
      const balanceChanged = balance !== (account?.balance ?? null)
      const body = {
        ...Object.fromEntries(FIELDS.map((k) => [k, form[k] === '' ? null : form[k]])),
        account_type: isBank ? form.account_type || null : null,
        ifsc: isBank ? form.ifsc || null : null,
        branch: isBank ? form.branch || null : null,
        balance,
        balance_updated_on: balanceChanged ? (balance === null ? null : todayISO()) : account?.balance_updated_on ?? null,
      }
      if (account) await api.update('accounts', account.id, body)
      else await api.create('accounts', body)
      await changed()
      notify(account ? 'Account updated' : 'Account added')
      onDone()
    })
  }

  const remove = () =>
    run(async () => {
      if (!window.confirm(`Delete "${account.name}"? Bills and expenses using it stay, just without an account.`)) return
      await api.remove('accounts', account.id)
      await changed()
      notify('Account deleted')
      onDone()
    })

  return (
    <form className="form" onSubmit={submit}>
      <div className="field-row">
        <Field label="Type">
          <select {...bind('kind')}>
            {Object.entries(ACCOUNT_KINDS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Name in the app">
          <input required maxLength={80} placeholder="HDFC Salary" {...bind('name')} />
        </Field>
      </div>

      {form.kind !== 'cash' && (
        <>
          <div className="field-row">
            <Field label={isCard ? 'Card issuer' : isBank ? 'Bank' : 'Provider'}>
              <input maxLength={80} placeholder={isBank ? 'HDFC Bank' : isCard ? 'SBI Card' : 'Paytm, PhonePe…'} {...bind('bank_name')} />
            </Field>
            <Field label="Name on account">
              <input maxLength={80} autoComplete="name" {...bind('holder_name')} />
            </Field>
          </div>
          <div className="field-row">
            <Field label={isCard ? 'Card number (last 4 digits)' : 'Account number'}>
              <input
                inputMode="numeric"
                maxLength={isCard ? 4 : 40}
                pattern={isCard ? '[0-9]{4}' : '[0-9A-Za-z \\-]{4,40}'}
                autoComplete="off"
                {...bind('account_number')}
              />
            </Field>
            {isBank && (
              <Field label="Account type">
                <select {...bind('account_type')}>
                  {Object.entries(ACCOUNT_TYPES).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
          {isBank && (
            <div className="field-row">
              <Field label="IFSC" hint="11 characters, like HDFC0001234">
                <input maxLength={11} autoCapitalize="characters" style={{ textTransform: 'uppercase' }} {...bind('ifsc')} />
              </Field>
              <Field label="Branch">
                <input maxLength={120} {...bind('branch')} />
              </Field>
            </div>
          )}
          {!isCard && (
            <Field label="UPI ID">
              <input maxLength={80} placeholder="name@okhdfcbank" autoCapitalize="none" {...bind('upi_id')} />
            </Field>
          )}
        </>
      )}

      <Field label={isCard ? 'Amount owed now (₹)' : 'Current balance (₹)'} hint="Optional. Used to warn you before an auto-debit if money is short.">
        <input type="number" inputMode="decimal" step="any" {...bind('balance')} />
      </Field>
      <Field label="Note">
        <input maxLength={200} placeholder="Optional" {...bind('note')} />
      </Field>
      <p className="hint-box">
        <Icon name="shield" size={16} /> Never save PINs, passwords, OTPs or CVV numbers here.
      </p>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel={account ? 'Save' : 'Add account'} onDelete={account ? remove : null} />
    </form>
  )
}
