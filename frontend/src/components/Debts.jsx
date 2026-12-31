import { inr, monthLabel } from '../format.js'
import { Icon } from './Icon.jsx'

/** Total kadam: what is still owed on EMIs and loans. */
export function Debts({ debts, link = true }) {
  if (!debts || (!debts.items.length && !debts.open_ended.length)) return null
  return (
    <section className="card debts">
      <div className="card-head">
        <h2>Total kadam</h2>
        {link && (
          <a href="#bills" className="link">
            Bills & EMIs
          </a>
        )}
      </div>
      <p className="eyebrow">Still to repay</p>
      <p className="debt-total num">{inr(debts.total)}</p>
      {debts.items.length > 0 && (
        <ul className="list">
          {debts.items.map((d) => (
            <li key={d.id} className="row block-row">
              <div>
                <strong>{d.name}</strong>
                <div className="muted small">
                  {d.payments_left === 1
                    ? `Last payment of ${inr(d.amount)} in ${monthLabel(d.last_month)}`
                    : `${d.payments_left} payments of ${inr(d.amount)} · last in ${monthLabel(d.last_month)}`}
                </div>
              </div>
              <span className="num strong">{inr(d.left)}</span>
            </li>
          ))}
        </ul>
      )}
      {debts.open_ended.length > 0 && (
        <p className="note">
          <Icon name="info" size={16} />
          <span>
            Not counted yet, because there is no last month: {debts.open_ended.map((o) => o.name).join(', ')} (
            {inr(debts.open_ended_monthly)} a month). Tap ✏️ on each in Bills & EMIs and set <strong>Last month</strong>{' '}
            to add them to the total.
          </span>
        </p>
      )}
    </section>
  )
}
