import { useState } from 'react'
import { AccountForm } from '../components/AccountForm.jsx'
import { Icon } from '../components/Icon.jsx'
import { Sheet } from '../components/Sheet.jsx'
import { DetailRow, Empty, PageHeader, StatTile } from '../components/ui.jsx'
import { ACCOUNT_KINDS, ACCOUNT_TYPES } from '../constants.js'
import { useApp, useResource } from '../context.js'
import { daysAgo, inr, shortDate } from '../format.js'

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

function AccountCard({ account, need, docCount, onEdit }) {
  const isCard = account.kind === 'card'
  const subtitle = [account.bank_name, account.kind === 'bank' && account.account_type ? `${ACCOUNT_TYPES[account.account_type]} account` : ACCOUNT_KINDS[account.kind]]
    .filter(Boolean)
    .join(' · ')

  return (
    <article className="card acct">
      <header className="acct-head">
        <span className="avatar square">{initials(account.name)}</span>
        <div className="acct-title">
          <h2>{account.name}</h2>
          <span className="muted small">{subtitle}</span>
        </div>
        <button type="button" className="btn small ghost" onClick={onEdit}>
          <Icon name="edit" size={15} /> Edit
        </button>
      </header>

      <div className="acct-balance">
        <span className="stat-label">{isCard ? 'Amount owed' : 'Balance'}</span>
        {account.balance === null ? (
          <button type="button" className="link" onClick={onEdit}>
            Add balance
          </button>
        ) : (
          <>
            <span className="stat-value">{inr(account.balance)}</span>
            {account.balance_updated_on && <span className="muted small">Updated {daysAgo(account.balance_updated_on)}</span>}
          </>
        )}
      </div>

      <dl className="details">
        <DetailRow label="Account holder" value={account.holder_name} />
        <DetailRow label={isCard ? 'Card' : 'Account number'} value={account.account_number} secret={!isCard} />
        <DetailRow label="IFSC" value={account.ifsc} />
        <DetailRow label="Branch" value={account.branch} />
        <DetailRow label="UPI ID" value={account.upi_id} />
      </dl>
      {account.note && <p className="muted small">{account.note}</p>}

      {(need || docCount > 0) && (
        <footer className="acct-foot">
          {need && (
            <span className={`badge ${need.shortfall > 0 ? 'critical' : need.shortfall === 0 ? 'good' : 'neutral'}`}>
              <Icon name={need.shortfall > 0 ? 'alert' : 'calendar'} size={14} />
              {need.shortfall > 0
                ? `${inr(need.shortfall)} short for ${need.items.join(', ')}`
                : `Needs ${inr(need.amount)} from ${shortDate(need.next_due)} for ${need.items.join(', ')}`}
            </span>
          )}
          {docCount > 0 && (
            <a className="badge neutral" href="#documents">
              <Icon name="file" size={14} /> {docCount} document{docCount === 1 ? '' : 's'}
            </a>
          )}
        </footer>
      )}
    </article>
  )
}

export default function Accounts() {
  const { accounts, summary: s } = useApp()
  const docs = useResource('documents')
  const [editing, setEditing] = useState(null)

  const holdings = accounts.filter((a) => a.kind !== 'card' && a.balance !== null)
  const total = holdings.reduce((sum, a) => sum + a.balance, 0)
  const owed = accounts.filter((a) => a.kind === 'card' && a.balance !== null).reduce((sum, a) => sum + a.balance, 0)
  const needed = (s?.account_needs ?? []).reduce((sum, n) => sum + n.amount, 0)
  const needFor = (id) => s?.account_needs.find((n) => n.account_id === id)
  const docsFor = (id) => (docs.items ?? []).filter((d) => d.account_id === id).length

  return (
    <div className="stack">
      <PageHeader
        title="Bank accounts"
        subtitle="Your banks, wallets and cards in one place, with the details you need to share or pay."
        actions={
          <button type="button" className="btn primary" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Add account
          </button>
        }
      />
      <div className="kpis three">
        <StatTile icon="bank" label="Total balance" value={inr(total)} sub={`${holdings.length} of ${accounts.filter((a) => a.kind !== 'card').length} accounts with a balance`} />
        <StatTile icon="calendar" tint="1" label="Due from your accounts soon" value={inr(needed)} sub="Rest of this month + next 14 days" />
        <StatTile icon="card" tint="neutral" label="Owed on cards" value={inr(owed)} />
      </div>

      {accounts.length === 0 ? (
        <section className="card">
          <Empty icon="bank" title="No accounts yet" action={<button type="button" className="btn primary" onClick={() => setEditing('new')}>Add account</button>}>
            Add your bank accounts so EMIs know where they are debited from, and you can check the balance before each debit.
          </Empty>
        </section>
      ) : (
        <div className="card-grid">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} need={needFor(a.id)} docCount={docsFor(a.id)} onEdit={() => setEditing(a)} />
          ))}
        </div>
      )}

      <p className="muted small privacy">
        <Icon name="shield" size={15} /> Account numbers stay hidden until you tap the eye icon. Never save PINs, passwords,
        OTPs or CVV numbers in any app.
      </p>

      <Sheet open={!!editing} title={editing === 'new' ? 'Add account' : 'Edit account'} onClose={() => setEditing(null)}>
        {editing && <AccountForm account={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
