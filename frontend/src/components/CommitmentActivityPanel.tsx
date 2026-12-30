import type { buildCommitmentActivity } from './commitmentActivity'
import './RecurringDetail.css'

const labels = {
  'later-debit': 'Observed debit after report',
  'billing-gap': 'Possible skipped billing cycle',
  'revocation-report': 'Marked as revoked (user-reported)',
  'price-change': 'Sustained observed price change',
}

export function CommitmentActivity({ events, currency, formatAmount }: {
  events: ReturnType<typeof buildCommitmentActivity>
  currency: unknown
  formatAmount: (amount: number) => string
}) {
  if (!events.length) return null
  return (
    <section className="rd-section-card" aria-labelledby="commitment-activity-title">
      <div className="rd-section-head">
        <h3 id="commitment-activity-title">Commitment activity</h3>
      </div>
      <p className="rd-section-copy">Gaps can reflect incomplete statement coverage. Verify current mandate status with your provider.</p>
      <ol className="rd-activity-list">
        {events.map((event, index) => (
          <li key={event.kind + event.date + index} data-kind={event.kind}>
            <time dateTime={event.date}>{event.date}</time>
            <span>{labels[event.kind]}</span>
            {event.earlierAmount !== undefined && <span>· {formatAmount(event.earlierAmount)} earlier</span>}
            {event.amount !== undefined && (
              <span>· {formatAmount(event.amount)}{event.kind === 'price-change' ? ' latest' : ''}</span>
            )}
            {event.elapsedDays !== undefined && <span>· {event.elapsedDays} days between observed debits</span>}
          </li>
        ))}
      </ol>
      {events.some(event => event.kind === 'revocation-report') && !events.some(event => event.kind === 'later-debit') && (
        <p className="rd-section-copy">No linked debits appear after that day in the loaded records.</p>
      )}
      <div className="rd-export-bar">
        <span className="rd-subhead">Download scoped evidence</span>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify({
              version: 1, currency, events, scope: 'Selected commitment activity. Issuer status unverified.',
            }, null, 2)], { type: 'application/json' }))
            const anchor = document.createElement('a')
            anchor.href = url
            anchor.download = 'finsight-commitment-activity.json'
            anchor.click()
            window.setTimeout(() => URL.revokeObjectURL(url), 1000)
          }}
        >
          Download this activity
        </button>
      </div>
    </section>
  )
}
