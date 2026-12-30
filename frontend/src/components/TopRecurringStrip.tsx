import { Plus, RefreshCw } from 'lucide-react'
import './TopRecurringStrip.css'

export interface TopRecurringItem {
  readonly id: string
  readonly name: string
  readonly amount: string
  readonly cadence: string
  readonly nextLabel: string | null
  readonly flagged: boolean
  readonly reported: boolean
  readonly onOpen: () => void
}

const TONE_CLASSES = ['trs-card--teal', 'trs-card--info', 'trs-card--inferred'] as const

function monogramFor(name: string): string {
  const cleaned = name.trim()
  if (!cleaned) return 'F'
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return cleaned.slice(0, 2).toUpperCase()
}

export function TopRecurringStrip({
  items,
  demoMode,
  loading,
  error,
  onImport,
  onViewAll,
}: {
  items: readonly TopRecurringItem[]
  demoMode: boolean
  loading: boolean
  error: boolean
  onImport: () => void
  onViewAll: () => void
}) {
  return (
    <section className="trs-section" aria-label="Top recurring commitments">
      <div className="trs-head">
        <div className="trs-title-group">
          <h2>Top recurring commitments</h2>
          <p>Highest-priority detected patterns in the loaded statement</p>
        </div>
        <div className="trs-actions">
          {!demoMode && (
            <button type="button" className="secondary-button trs-pill-btn" onClick={onImport}>
              <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
              Import CSV
            </button>
          )}
          <button type="button" className="text-button" onClick={onViewAll}>
            View all
          </button>
        </div>
      </div>

      {error ? (
        <div className="trs-empty" role="alert">
          Commitments are unavailable. Refresh analysis to retry.
        </div>
      ) : loading ? (
        <div className="trs-empty" role="status">
          Loading recurring commitments…
        </div>
      ) : items.length === 0 ? (
        <div className="trs-empty">
          <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>No recurring patterns detected in this view yet.</span>
        </div>
      ) : (
        <div className="trs-grid">
          {items.slice(0, 3).map((item, idx) => {
            const tone = TONE_CLASSES[idx % TONE_CLASSES.length]
            return (
              <button
                key={item.id}
                type="button"
                className={`trs-card ${tone}`}
                aria-label={`Inspect ${item.name}`}
                onClick={item.onOpen}
              >
                <div className="trs-card-top">
                  <span className="trs-monogram" aria-hidden="true">{monogramFor(item.name)}</span>
                  <span className="trs-status-group">
                    {item.reported ? (
                      <span className="badge-revoked trs-mini-pill">User-reported</span>
                    ) : item.flagged ? (
                      <span className="badge-attention trs-mini-pill">Review</span>
                    ) : (
                      <span className="trs-signal-dot" aria-hidden="true" />
                    )}
                  </span>
                </div>

                <div className="trs-merchant">{item.name}</div>

                <div className="trs-meta-row">
                  <div className="trs-meta-col">
                    <span className="trs-meta-label">Typical</span>
                    <strong className="trs-meta-val tabular-nums">{item.amount}</strong>
                  </div>
                  <div className="trs-meta-col">
                    <span className="trs-meta-label">Cadence</span>
                    <span className="trs-meta-sub">{item.cadence}</span>
                  </div>
                  <div className="trs-meta-col trs-meta-col--end">
                    <span className="trs-meta-label">Next est.</span>
                    {item.nextLabel ? (
                      <span className="trs-next-pill tabular-nums">{item.nextLabel}</span>
                    ) : (
                      <span className="trs-meta-sub">Unscheduled</span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
