import { useApp } from '../context.js'
import { capitalize, inr } from '../format.js'
import { Icon } from './Icon.jsx'
import { Meter, toneFor } from './ui.jsx'

export const NAV_GROUPS = [
  { title: 'Overview', items: ['home'] },
  { title: 'Money', items: ['spend', 'bills', 'plan'] },
  { title: 'Records', items: ['accounts', 'documents'] },
  { title: 'Account', items: ['settings'] },
]

/** How many things in each section need the user's attention. */
export function attentionCounts(s) {
  if (!s) return {}
  return {
    bills: s.dues.filter((d) => ['overdue', 'confirm', 'due_today'].includes(d.status)).length,
    documents: s.documents_expiring.length,
  }
}

function TodayMini({ s, onNavigate }) {
  const { limit_today: limit, remaining_today: remaining } = s.daily
  const over = remaining < 0
  return (
    <a className="side-today" href="#home" onClick={onNavigate}>
      <span className="stat-label">{over ? 'Over today’s limit by' : 'Left to spend today'}</span>
      <strong className={over ? 'negative' : ''}>{inr(Math.abs(remaining))}</strong>
      <Meter
        value={s.spent_today}
        max={limit}
        tone={toneFor(s.spent_today, limit)}
        label={`Spent ${inr(s.spent_today)} of ${inr(limit)} today`}
      />
      <span className="muted small">
        {inr(s.spent_today)} of {inr(limit)} spent
      </span>
    </a>
  )
}

/**
 * The main menu. On desktop it sits on the left and can collapse to icons;
 * on phones the same menu slides in as a drawer.
 */
export function Sidebar({ pages, page, collapsed = false, drawer = false, onNavigate, onClose }) {
  const { summary: s, user, logout, openExpense } = useApp()
  const counts = attentionCounts(s)
  const initial = (user.username || '?').charAt(0).toUpperCase()

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${drawer ? 'drawer' : ''}`} aria-label="Main menu">
      <div className="side-top">
        <a className="brand" href="#home" onClick={onNavigate}>
          <img src="/icons/icon-192.png" alt="" width="36" height="36" />
          <span className="side-text brand-text">
            <strong>Paisa Planner</strong>
            <small>Personal finance</small>
          </span>
        </a>
        {drawer && (
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close menu">
            <Icon name="close" />
          </button>
        )}
      </div>

      <button
        type="button"
        className="btn primary side-add"
        onClick={() => {
          onNavigate?.()
          openExpense()
        }}
        title={collapsed ? 'Add expense' : undefined}
        aria-label="Add expense"
      >
        <Icon name="plus" size={18} />
        <span className="side-text">Add expense</span>
      </button>

      {/* The dashboard already shows today's figure in full. */}
      {s && !collapsed && (drawer || page !== 'home') && <TodayMini s={s} onNavigate={onNavigate} />}

      <nav className="side-nav" aria-label="Sections">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="nav-group">
            <span className="nav-title side-text">{group.title}</span>
            {group.items.map((id) => (
              <a
                key={id}
                href={`#${id}`}
                className={id === page ? 'on' : ''}
                aria-current={id === page ? 'page' : undefined}
                title={collapsed ? pages[id].label : undefined}
                onClick={onNavigate}
              >
                <Icon name={pages[id].icon} size={19} />
                <span className="side-text">{pages[id].label}</span>
                {counts[id] > 0 && (
                  <span className="nav-badge" aria-label={`${counts[id]} need attention`}>
                    {counts[id]}
                  </span>
                )}
              </a>
            ))}
          </div>
        ))}
      </nav>

      <div className="side-user">
        <span className="avatar">{initial}</span>
        <span className="side-user-name side-text">
          <strong>{capitalize(user.username) || 'Offline'}</strong>
          <span>Personal account</span>
        </span>
        <button type="button" className="icon-btn" onClick={logout} aria-label="Log out" title="Log out">
          <Icon name="logout" size={18} />
        </button>
      </div>
    </aside>
  )
}
