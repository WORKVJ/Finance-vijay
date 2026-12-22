import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { Field, FormActions, FormError, Segmented, useSubmit } from '../components/forms.jsx'
import { Icon } from '../components/Icon.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { PageHeader } from '../components/ui.jsx'
import { useApp } from '../context.js'
import { capitalize, todayISO } from '../format.js'
import { useTheme } from '../theme.js'

function Appearance() {
  const [theme, setTheme] = useTheme()
  return (
    <section className="card">
      <h2>Appearance</h2>
      <p className="muted small">Saved on this device.</p>
      <div style={{ marginTop: 14 }}>
        <Segmented
          value={theme}
          onChange={setTheme}
          options={{
            light: (
              <>
                <Icon name="sun" size={17} /> Light
              </>
            ),
            dark: (
              <>
                <Icon name="moon" size={17} /> Dark
              </>
            ),
          }}
          label="Theme"
        />
      </div>
    </section>
  )
}

const STORAGE_TEXT = {
  local: {
    icon: 'database',
    tone: 't-accent',
    title: 'Saved on this computer',
    text: (
      <>
        In <code>backend/data/finance.db</code>, which also holds your uploaded documents. The folder sits inside
        OneDrive, so OneDrive keeps a copy too.
      </>
    ),
  },
  cloud: {
    icon: 'database',
    tone: 't-accent',
    title: 'Saved in your cloud database',
    text: 'Your figures and documents are kept in the database linked to this website, so they survive restarts and updates.',
  },
  temporary: {
    icon: 'alert',
    tone: 'danger',
    title: 'Not saved permanently',
    text: (
      <>
        This website has no database linked yet, so everything is lost when the host restarts it. Add a{' '}
        <code>DATABASE_URL</code> on your host (see the README).
      </>
    ),
  },
}

function YourData({ storage }) {
  const info = STORAGE_TEXT[storage] ?? STORAGE_TEXT.local
  return (
    <section className="card">
      <h2>Your data</h2>
      <div className="storage-line">
        <span className={`chip-icon ${info.tone}`}>
          <Icon name={info.icon} size={18} />
        </span>
        <div>
          <strong>{info.title}</strong>
          <p className="muted small">{info.text}</p>
        </div>
      </div>
    </section>
  )
}

function PasswordForm({ onDone }) {
  const { notify } = useApp()
  const [form, setForm] = useState({ current: '', next: '', again: '' })
  const { busy, error, run } = useSubmit()
  const bind = (key) => ({ value: form[key], onChange: (e) => setForm({ ...form, [key]: e.target.value }) })

  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      if (form.next !== form.again) throw new Error('The new passwords don’t match.')
      await api.changePassword({ current_password: form.current, new_password: form.next })
      notify('Password changed. Other devices need to log in again.')
      onDone()
    })
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Current password">
        <input type="password" autoComplete="current-password" required {...bind('current')} />
      </Field>
      <Field label="New password" hint="At least 6 characters. Longer is safer.">
        <input type="password" autoComplete="new-password" minLength={6} required {...bind('next')} />
      </Field>
      <Field label="New password again">
        <input type="password" autoComplete="new-password" minLength={6} required {...bind('again')} />
      </Field>
      <FormError error={error} />
      <FormActions busy={busy} saveLabel="Change password" />
    </form>
  )
}

function PlanStart() {
  const { changed, notify } = useApp()
  const [value, setValue] = useState(null)
  const { busy, error, run } = useSubmit()

  useEffect(() => {
    api.getSettings().then((st) => setValue(st.plan_start ?? '')).catch(() => setValue(''))
  }, [])

  if (value === null) return null
  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      await api.saveSettings({ plan_start: value || null })
      await changed()
      notify('Start date saved')
    })
  }

  return (
    <section className="card">
      <h2>Tracking start date</h2>
      <p className="muted small">
        In the month you started, the spending budget only counts from this day, so days before you used the app don’t
        inflate your daily limit. Clear it to count the whole month.
      </p>
      <form className="form" onSubmit={submit}>
        <Field label="Started tracking on">
          <input type="date" max={todayISO()} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <FormError error={error} />
        <FormActions busy={busy} saveLabel="Save" />
      </form>
    </section>
  )
}

export default function Settings() {
  const { user, logout, summary } = useApp()
  const [changingPassword, setChangingPassword] = useState(false)

  return (
    <div className="stack">
      <PageHeader title="Settings" subtitle="Login, appearance, budget start and app install." />
      <div className="grid-2">
        <div className="stack">
          <section className="card">
            <h2>Login</h2>
            <div className="profile">
              <span className="avatar large">{(user.username || '?').charAt(0).toUpperCase()}</span>
              <div>
                <strong>{capitalize(user.username) || 'Offline'}</strong>
                <span className="muted small block">Logged in on this device for 30 days</span>
              </div>
            </div>
            <div className="form-actions">
              <button type="button" className="btn outline grow" onClick={() => setChangingPassword(true)}>
                Change password
              </button>
              <button type="button" className="btn ghost grow" onClick={logout}>
                <Icon name="logout" size={17} /> Log out
              </button>
            </div>
          </section>
          <PlanStart />
        </div>
        <div className="stack">
          <section className="card">
            <h2>Install on your phone</h2>
            <p className="muted small">
              <strong>Android (Chrome):</strong> open the menu ⋮ and tap <strong>Install app</strong>.
              <br />
              <strong>iPhone (Safari):</strong> tap Share, then <strong>Add to Home Screen</strong>.
              <br />
              <strong>Computer (Chrome / Edge):</strong> click the install icon in the address bar.
            </p>
          </section>
          <Appearance />
          <YourData storage={summary?.server?.storage} />
        </div>
      </div>

      <Sheet open={changingPassword} title="Change password" onClose={() => setChangingPassword(false)}>
        {changingPassword && <PasswordForm onDone={() => setChangingPassword(false)} />}
      </Sheet>
    </div>
  )
}
