import { useState } from 'react'
import { api } from '../api.js'
import { Field, FormError, useSubmit } from '../components/forms.jsx'
import { Icon } from '../components/Icon.jsx'

const FEATURES = [
  { icon: 'wallet', text: 'A daily spending limit that adjusts itself' },
  { icon: 'calendar', text: 'EMI and bill reminders before they are due' },
  { icon: 'piggy', text: 'Savings set aside first, every month' },
  { icon: 'shield', text: 'Bank details and documents in one safe place' },
]

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const { busy, error, run } = useSubmit()

  const submit = (e) => {
    e.preventDefault()
    run(async () => onLogin(await api.login(username, password)))
  }

  return (
    <main className="login">
      <aside className="login-brand" aria-hidden="true">
        <div className="brand">
          <img src="/icons/icon-192.png" alt="" width="40" height="40" />
          <span>Paisa Planner</span>
        </div>
        <div>
          <h2>Plan every rupee. Spend without worry.</h2>
          <p>Your salary, EMIs, savings and daily spending, worked out for you and kept up to date.</p>
          <ul className="login-features">
            {FEATURES.map((f) => (
              <li key={f.text}>
                <span className="chip-icon">
                  <Icon name={f.icon} size={18} />
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="login-foot">
          <Icon name="lock" size={15} /> Private to you. Nothing is shared with anyone.
        </p>
      </aside>

      <section className="login-panel">
        <form className="form login-form" onSubmit={submit}>
          <img className="login-logo" src="/icons/icon-192.png" alt="" width="52" height="52" />
          <div>
            <h1>Welcome back</h1>
            <p className="muted">Log in to see your money plan.</p>
          </div>
          <Field label="Username">
            <input
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="Your username"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="Password">
            <div className="input-wrap">
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Your password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="icon-btn small"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
              </button>
            </div>
          </Field>
          <FormError error={error} />
          <button type="submit" className="btn primary large block" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
          </button>
          <p className="login-note">
            <Icon name="lock" size={14} /> You stay logged in on this device for 30 days.
          </p>
        </form>
      </section>
    </main>
  )
}
