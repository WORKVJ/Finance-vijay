import { useEffect, useRef, useState } from 'react'
import { useApp } from '../context.js'
import { capitalize } from '../format.js'
import { useTheme } from '../theme.js'
import { Icon } from './Icon.jsx'

/** Open/close state for a dropdown that closes on outside click or Escape. */
function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

const ALERT_ICON = { danger: 'alert', warn: 'clock', info: 'info' }
const ORDER = { danger: 0, warn: 1, info: 2 }

function AlertsMenu() {
  const { summary } = useApp()
  const alerts = [...(summary?.alerts ?? [])].sort((a, b) => ORDER[a.level] - ORDER[b.level])
  const { open, setOpen, ref } = usePopover()

  return (
    <div className="popover-wrap" ref={ref}>
      <button
        type="button"
        className="icon-btn"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Alerts: ${alerts.length}`}
        title="Alerts"
      >
        <Icon name="bell" />
        {alerts.length > 0 && <span className="dot-count">{alerts.length}</span>}
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Alerts">
          <div className="popover-head">
            <strong>Alerts</strong>
            <span className="tag">{alerts.length}</span>
          </div>
          {alerts.length === 0 ? (
            <p className="empty">All clear. Nothing needs your attention.</p>
          ) : (
            <ul className="popover-list">
              {alerts.map((a) => (
                <li key={a.text}>
                  <a className="pop-alert" href={`#${a.target ?? 'home'}`} onClick={() => setOpen(false)}>
                    <span className={`chip-icon sm ${a.level}`}>
                      <Icon name={ALERT_ICON[a.level]} size={15} />
                    </span>
                    <span>{a.text}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function UserMenu({ isDesktop }) {
  const { user, logout } = useApp()
  const { open, setOpen, ref } = usePopover()
  const [theme, setTheme] = useTheme()
  const initial = (user.username || '?').charAt(0).toUpperCase()
  const close = () => setOpen(false)
  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark')

  return (
    <div className="popover-wrap" ref={ref}>
      {isDesktop ? (
        <button type="button" className="user-chip" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Account menu">
          <span className="avatar">{initial}</span>
          {capitalize(user.username) || 'Offline'}
          <Icon name="down" size={16} />
        </button>
      ) : (
        <button type="button" className="avatar as-button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Account menu">
          {initial}
        </button>
      )}
      {open && (
        <div className="popover narrow" role="menu" aria-label="Account">
          <div className="popover-head">
            <span className="avatar">{initial}</span>
            <span className="grow">
              <strong>{capitalize(user.username) || 'Offline'}</strong>
              <span className="muted small block">Personal account</span>
            </span>
          </div>
          <a role="menuitem" className="menu-item" href="#accounts" onClick={close}>
            <Icon name="bank" size={18} /> Bank accounts
          </a>
          <a role="menuitem" className="menu-item" href="#documents" onClick={close}>
            <Icon name="file" size={18} /> Documents
          </a>
          <a role="menuitem" className="menu-item" href="#settings" onClick={close}>
            <Icon name="settings" size={18} /> Settings
          </a>
          <button role="menuitem" type="button" className="menu-item" onClick={toggleTheme}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} /> {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
          <div className="menu-sep" />
          <button role="menuitem" type="button" className="menu-item danger" onClick={logout}>
            <Icon name="logout" size={18} /> Log out
          </button>
        </div>
      )}
    </div>
  )
}

const today = () =>
  new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export function TopBar({ title, isDesktop, collapsed, onMenu }) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-btn"
        onClick={onMenu}
        aria-label={isDesktop ? (collapsed ? 'Expand menu' : 'Collapse menu') : 'Open menu'}
        title={isDesktop ? (collapsed ? 'Expand menu' : 'Collapse menu') : 'Menu'}
      >
        <Icon name={isDesktop ? 'panel' : 'menu'} />
      </button>
      {isDesktop ? (
        <div className="crumbs">
          <span className="muted">Paisa Planner</span>
          <Icon name="right" size={14} />
          <strong>{title}</strong>
        </div>
      ) : (
        <a className="brand" href="#home">
          <img src="/icons/icon-192.png" alt="" width="28" height="28" />
          <span>Paisa Planner</span>
        </a>
      )}
      <div className="topbar-actions">
        {isDesktop && (
          <span className="topbar-date">
            <Icon name="calendar" size={15} /> {today()}
          </span>
        )}
        <AlertsMenu />
        {isDesktop && <span className="topbar-divider" />}
        <UserMenu isDesktop={isDesktop} />
      </div>
    </header>
  )
}
