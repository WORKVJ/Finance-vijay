import { Icon } from '../components/Icon.jsx'
import { PageHeader } from '../components/ui.jsx'
import { useApp } from '../context.js'

const LINKS = [
  { id: 'accounts', icon: 'bank', title: 'Bank accounts', text: 'Account details, balances and UPI IDs' },
  { id: 'documents', icon: 'file', title: 'Documents', text: 'ID proofs, loan papers, insurance' },
  { id: 'settings', icon: 'settings', title: 'Settings', text: 'Password, budget start, install' },
]

export default function More() {
  const { logout } = useApp()
  return (
    <div className="stack">
      <PageHeader title="More" />
      <section className="card">
        <ul className="list">
          {LINKS.map((l) => (
            <li key={l.id}>
              <a className="row tappable link-row" href={`#${l.id}`}>
                <span className="link-icon">
                  <Icon name={l.icon} size={20} />
                </span>
                <span className="grow">
                  <strong>{l.title}</strong>
                  <span className="muted small block">{l.text}</span>
                </span>
                <Icon name="right" size={18} />
              </a>
            </li>
          ))}
        </ul>
      </section>
      <button type="button" className="btn ghost block" onClick={logout}>
        <Icon name="logout" size={18} /> Log out
      </button>
    </div>
  )
}
