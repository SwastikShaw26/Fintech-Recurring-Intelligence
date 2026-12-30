import { Bell, CalendarDays, CreditCard, Search } from 'lucide-react'
import type { AppRouteId } from '../routing.ts'
import './OverviewRightRail.css'

export function OverviewRightRail({
  demoMode,
  privateMode,
  currency,
  transactionCount,
  commitmentCount,
  alertCount,
  recurringShare,
  onNavigate,
}: {
  demoMode: boolean
  privateMode: boolean
  currency: string
  transactionCount: number
  commitmentCount: number
  alertCount: number
  recurringShare: number | null
  onNavigate: (route: AppRouteId) => void
}) {
  const flaggedPercent =
    transactionCount > 0 ? Math.min(100, Math.round((alertCount / transactionCount) * 100)) : 0
  const recurringPercent =
    recurringShare !== null && Number.isFinite(recurringShare)
      ? Math.max(0, Math.min(100, Math.round(recurringShare * 100)))
      : null

  return (
    <div className="orr-stack">
      {/* Quick Actions & Workspace Snapshot */}
      <section className="orr-card" aria-label="Quick actions and workspace snapshot">
        <div className="orr-card-head">
          <h2>Quick Actions</h2>
          <span className="orr-chip">{privateMode ? 'Private tab' : 'Synthetic'}</span>
        </div>

        <div className={demoMode ? 'orr-actions-grid orr-actions-grid--3' : 'orr-actions-grid'}>
          {!demoMode && (
            <button type="button" className="orr-action-btn" onClick={() => onNavigate('import')}>
              <span className="orr-circle-icon" aria-hidden="true">
                <CreditCard size={17} strokeWidth={1.75} />
              </span>
              <span>Import</span>
            </button>
          )}
          <button type="button" className="orr-action-btn" onClick={() => onNavigate('forecast')}>
            <span className="orr-circle-icon" aria-hidden="true">
              <CalendarDays size={17} strokeWidth={1.75} />
            </span>
            <span>Forecast</span>
          </button>
          <button type="button" className="orr-action-btn" onClick={() => onNavigate('review')}>
            <span className="orr-circle-icon" aria-hidden="true">
              <Bell size={17} strokeWidth={1.75} />
            </span>
            <span>Review</span>
          </button>
          <button type="button" className="orr-action-btn" onClick={() => onNavigate('ask')}>
            <span className="orr-circle-icon" aria-hidden="true">
              <Search size={17} strokeWidth={1.75} />
            </span>
            <span>Ask</span>
          </button>
        </div>

        <dl className="orr-snapshot">
          <div>
            <dt>Loaded transactions</dt>
            <dd className="tabular-nums">{transactionCount}</dd>
          </div>
          <div>
            <dt>Detected patterns</dt>
            <dd className="tabular-nums">{commitmentCount}</dd>
          </div>
          <div>
            <dt>Dataset currency</dt>
            <dd className="mono-meta">{currency}</dd>
          </div>
        </dl>
      </section>

      {/* Review & Coverage Progress Card */}
      <section className="orr-card" aria-label="Review and coverage progress">
        <div className="orr-card-head">
          <h2>Review &amp; Coverage</h2>
          <span className="orr-chip orr-chip--inferred tabular-nums">{flaggedPercent}% flagged</span>
        </div>

        <div className="orr-meter">
          <div className="orr-meter-head">
            <span>Open review signals</span>
            <strong className="tabular-nums">
              {alertCount} / {transactionCount}
            </strong>
          </div>
          <progress
            className="orr-progress"
            max={Math.max(1, transactionCount)}
            value={Math.min(alertCount, Math.max(1, transactionCount))}
            aria-label="Open review signals relative to loaded transactions"
          />
          <small className="orr-meter-note">
            {alertCount === 0
              ? 'No open signals require review in this dataset.'
              : `${alertCount} signal${alertCount === 1 ? '' : 's'} flagged across ${transactionCount} loaded rows.`}
          </small>
        </div>

        {recurringPercent !== null && (
          <div className="orr-meter">
            <div className="orr-meter-head">
              <span>Recurring share of debits</span>
              <strong className="tabular-nums">{recurringPercent}%</strong>
            </div>
            <progress
              className="orr-progress orr-progress--brand"
              max={100}
              value={recurringPercent}
              aria-label="Recurring share of observed debits"
            />
            <small className="orr-meter-note">
              Observed share derived from loaded debit history.
            </small>
          </div>
        )}
      </section>
    </div>
  )
}
