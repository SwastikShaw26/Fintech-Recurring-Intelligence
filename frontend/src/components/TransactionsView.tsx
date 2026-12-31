import { useState } from 'react'
import { CreditCard, Download, RefreshCw, Search, ShieldCheck } from 'lucide-react'
import { filterTransactions, transactionsCsv, type DirectionFilter } from './transactionsExport'
import './TransactionsView.css'

type AnyRecord = Record<string, unknown>

function pretty(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Not recorded'
  return String(value).replaceAll('_', ' ')
}

function valueFor(item: AnyRecord, keys: string[], fallback: unknown = 'Not recorded') {
  for (const key of keys) {
    if (item[key] !== undefined && item[key] !== null) return item[key]
  }
  return fallback
}

export function TransactionsView({
  transactions,
  search,
  onSearchChange,
  privateMode,
  loading,
  formatAmount,
}: {
  transactions: AnyRecord[]
  search: string
  onSearchChange: (value: string) => void
  privateMode: boolean
  loading: boolean
  formatAmount: (value: unknown) => string
}) {
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all')
  const [flaggedOnly, setFlaggedOnly] = useState(false)

  const filtered = filterTransactions(transactions, {
    search,
    direction: directionFilter,
    flaggedOnly,
  })

  const debitCount = filtered.filter(tx => String(tx.direction ?? 'debit').toLowerCase() === 'debit').length
  const creditCount = filtered.filter(tx => String(tx.direction ?? '').toLowerCase() === 'credit').length
  const flaggedCount = filtered.filter(tx => Boolean(tx.review_required || tx.refund_status)).length
  const hasFilters = Boolean(search.trim() || directionFilter !== 'all' || flaggedOnly)

  function clearFilters() {
    onSearchChange('')
    setDirectionFilter('all')
    setFlaggedOnly(false)
  }

  function exportTransactions() {
    if (!filtered.length) return
    const file = new Blob(['\ufeff', transactionsCsv(filtered)], { type: 'text/csv;charset=utf-8' })
    const href = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = href
    link.download = 'finsight-transactions.csv'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 1000)
  }

  return (
    <div className="tx-view">
      <section className="tx-kpis fm-stagger" aria-label="Visible transaction summary">
        <div className="tx-kpi-card fm-card-interactive">
          <div className="tx-kpi-head">
            <span>Visible transactions</span>
            <span className="tx-kpi-icon tx-kpi-icon--brand" aria-hidden="true">
              <CreditCard size={15} strokeWidth={1.75} />
            </span>
          </div>
          <strong className="tabular-nums">{filtered.length}</strong>
          <small>Loaded records matching active filters</small>
        </div>

        <div className="tx-kpi-card fm-card-interactive">
          <div className="tx-kpi-head">
            <span>Debits shown</span>
            <span className="tx-kpi-icon tx-kpi-icon--neutral" aria-hidden="true">
              <RefreshCw size={15} strokeWidth={1.75} />
            </span>
          </div>
          <strong className="tabular-nums">{debitCount}</strong>
          <small>Outgoing payment rows</small>
        </div>

        <div className="tx-kpi-card fm-card-interactive">
          <div className="tx-kpi-head">
            <span>Credits / refunds</span>
            <span className="tx-kpi-icon tx-kpi-icon--positive" aria-hidden="true">
              <ShieldCheck size={15} strokeWidth={1.75} />
            </span>
          </div>
          <strong className="tabular-nums">{creditCount}</strong>
          <small>Incoming credits and possible refunds</small>
        </div>

        <div className="tx-kpi-card fm-card-interactive">
          <div className="tx-kpi-head">
            <span>Flagged for review</span>
            <span className="tx-kpi-icon tx-kpi-icon--attention" aria-hidden="true">
              <Search size={15} strokeWidth={1.75} />
            </span>
          </div>
          <strong className="tabular-nums">{flaggedCount}</strong>
          <small>Amount deviations or refund matches</small>
        </div>
      </section>

      <section className="panel tx-panel">
        <div className="panel-heading">
          <div>
            <h2>All transactions</h2>
            <p>{privateMode ? 'Imported' : 'Synthetic'} records with detector review flags where available.</p>
          </div>
          <span className="period-pill tabular-nums" aria-live="polite">
            {filtered.length} records
          </span>
        </div>

        <div className="tx-toolbar">
          <div className="search-box tx-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              aria-label="Search transactions"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search descriptions, dates, or amounts"
            />
          </div>

          <div className="tx-filters">
            <div className="tx-segmented" role="group" aria-label="Filter by direction">
              {([
                ['all', 'All'],
                ['debit', 'Debits'],
                ['credit', 'Credits'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="tx-seg-btn"
                  aria-pressed={directionFilter === id}
                  onClick={() => setDirectionFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className={flaggedOnly ? 'tx-flag-btn is-active' : 'tx-flag-btn'}
              aria-pressed={flaggedOnly}
              onClick={() => setFlaggedOnly(current => !current)}
            >
              Needs review
            </button>

            {hasFilters && (
              <button type="button" className="text-button-subtle" onClick={clearFilters}>
                Clear filters
              </button>
            )}

            <button
              type="button"
              className="secondary-button tx-export-btn"
              onClick={exportTransactions}
              disabled={!filtered.length || loading}
              title={filtered.length ? 'Export visible transactions as CSV' : 'No visible transactions to export'}
            >
              <Download size={15} strokeWidth={1.75} aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="table-scroll tx-table-wrap">
          <table className="transaction-table" aria-label="Transactions">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Description</th>
                <th scope="col">Method</th>
                <th scope="col">Direction</th>
                <th scope="col">Review</th>
                <th className="numeric" scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((tx, index) => {
                const isCredit = String(tx.direction ?? '').toLowerCase() === 'credit'
                return (
                  <tr key={String(tx.transaction_id ?? tx.id ?? index)}>
                    <td data-label="Date" className="tx-date tabular-nums">
                      {pretty(valueFor(tx, ['date', 'transaction_date']))}
                    </td>
                    <td data-label="Description">
                      <strong className="tx-desc">
                        {String(
                          valueFor(
                            tx,
                            ['description', 'merchant', 'normalized_description'],
                            'Unknown',
                          ),
                        )}
                      </strong>
                      {Boolean(tx.review_required && tx.review_reason) && (
                        <p className="transaction-review-reason">
                          {String(tx.review_reason)}
                        </p>
                      )}
                    </td>
                    <td data-label="Method">
                      <span className="mono-meta">{pretty(valueFor(tx, ['payment_method', 'method']))}</span>
                    </td>
                    <td data-label="Direction">
                      <span className={isCredit ? 'badge-confirmed' : 'direction-pill'}>
                        {pretty(valueFor(tx, ['direction'], 'debit'))}
                      </span>
                    </td>
                    <td data-label="Review">
                      <div className="tx-badges">
                        {tx.refund_status === 'matched_credit' || tx.refund_status === 'matched_debit' ? (
                          <span
                            className="review-pill"
                            title="A single same-amount debit matched this labeled credit within 30 days."
                          >
                            {tx.refund_status === 'matched_credit' ? 'Possible refund' : 'Possible refunded debit'}
                          </span>
                        ) : tx.refund_status === 'review' ? (
                          <span className="review-pill">Review refund credit</span>
                        ) : null}
                        {tx.review_required ? (
                          <span className="review-pill">Review</span>
                        ) : !tx.refund_status ? (
                          <span className="no-review">Not flagged</span>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Amount" className={isCredit ? 'numeric amount-cell tx-amount-credit' : 'numeric amount-cell'}>
                      {isCredit ? '+' : ''}
                      {formatAmount(valueFor(tx, ['amount'], 0))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {filtered.length === 0 && !loading && (
            <div className="empty-state">
              <p>No transactions match this search.</p>
              {hasFilters && (
                <button type="button" className="secondary-button" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
