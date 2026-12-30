import { useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { fetchGraphEvidence, type GraphEvidence } from '../services/graphEvidence'
import './RecurringDetail.css'

type GraphState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; evidence: GraphEvidence }

export function GraphEvidencePanel({ api, analysisId, commitmentId, hosted, formatAmount }: {
  api: string
  analysisId?: string
  commitmentId: string
  hosted: boolean
  formatAmount: (amount: number) => string
}) {
  const { token } = useAuth()
  const [state, setState] = useState<GraphState | null>(null)
  const request = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => request.current?.abort(), [])

  async function loadEvidence() {
    if (!analysisId || !commitmentId || hosted) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setState({ status: 'loading' })
    try {
      const evidence = await fetchGraphEvidence(api, analysisId, commitmentId, controller.signal, analysisId === 'demo' ? null : token)
      if (!controller.signal.aborted) setState({ status: 'ready', evidence })
    } catch (error) {
      if (!controller.signal.aborted) {
        setState({ status: 'error', message: error instanceof Error ? error.message : 'Could not load graph evidence.' })
      }
    }
  }

  const evidence = state?.status === 'ready' ? state.evidence : null
  const sortedTx = evidence
    ? [...evidence.supporting_transactions].sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    : []
  const svgWidth = 500
  const padding = 52
  const baselineY = 26

  return (
    <section className="rd-section-card" aria-labelledby="graph-evidence-heading">
      <div className="rd-section-head">
        <h3 id="graph-evidence-heading">Relationship evidence</h3>
        {!hosted && analysisId && (
          <button
            type="button"
            className="secondary-button"
            disabled={state?.status === 'loading'}
            onClick={loadEvidence}
          >
            {state?.status === 'error' ? 'Retry graph evidence' : 'Load graph evidence'}
          </button>
        )}
      </div>

      {hosted ? (
        <p className="rd-section-copy">Graph evidence requires an account-scoped API for hosted statements.</p>
      ) : !analysisId ? (
        <p className="rd-section-copy">Import a statement to look up relationships for its detected commitments.</p>
      ) : null}

      {state?.status === 'loading' && (
        <p role="status" className="rd-section-copy">Loading graph evidence…</p>
      )}
      {state?.status === 'error' && (
        <div role="alert" className="status-banner status-banner--warning">{state.message}</div>
      )}

      {evidence && (
        <div aria-live="polite">
          <div className="rd-merchant-node">
            <div>
              <span className="rd-subhead">
                Evidence source: {evidence.source === 'neo4j'
                  ? 'Neo4j'
                  : analysisId === 'demo'
                    ? 'Synthetic demo records'
                    : evidence.source === 'memory'
                      ? 'Current analysis cache'
                      : 'Relationship evidence API'}
              </span>
              <div className="rd-merchant-name">
                {evidence.merchant.resolution_method === 'graph'
                  ? <>Linked merchant: {evidence.merchant.display_name}</>
                  : 'Merchant link unresolved.'}
              </div>
            </div>
            <span className={evidence.merchant.resolution_method === 'graph' ? 'badge-confirmed' : 'badge-inferred'}>
              {evidence.merchant.resolution_method || 'unresolved'}
            </span>
          </div>

          {sortedTx.length > 0 && (
            <div className="rd-graph-timeline-wrap">
              <svg
                className="rd-graph-svg"
                viewBox={`0 0 ${svgWidth} 84`}
                role="img"
                aria-label={`Timeline of ${sortedTx.length} supporting transactions`}
              >
                <line
                  x1={padding}
                  y1={baselineY}
                  x2={svgWidth - padding}
                  y2={baselineY}
                  className="rd-graph-axis"
                  strokeDasharray={sortedTx.length === 1 ? '4 4' : undefined}
                />
                {sortedTx.map((tx, idx) => {
                  const cx = sortedTx.length === 1
                    ? svgWidth / 2
                    : padding + (idx / (sortedTx.length - 1)) * (svgWidth - 2 * padding)
                  return (
                    <g key={tx.transaction_id || idx}>
                      <circle cx={cx} cy={baselineY} r="5" className="rd-graph-dot" />
                      <text x={cx} y={baselineY + 22} textAnchor="middle" className="rd-graph-date">
                        {tx.date || ''}
                      </text>
                      <text x={cx} y={baselineY + 38} textAnchor="middle" className="rd-graph-amount">
                        {formatAmount(Math.abs(tx.amount || 0))}
                      </text>
                    </g>
                  )
                })}
              </svg>
            </div>
          )}

          <h4 className="rd-subhead">Statement descriptors</h4>
          {evidence.descriptors.length ? (
            <ul className="rd-list">
              {evidence.descriptors.map(descriptor => <li key={descriptor}>{descriptor}</li>)}
            </ul>
          ) : (
            <p className="rd-section-copy">No descriptors recorded for this commitment.</p>
          )}

          <h4 className="rd-subhead">Supporting transactions</h4>
          {evidence.supporting_transactions.length ? (
            <ul className="rd-list">
              {evidence.supporting_transactions.map(row => (
                <li key={row.transaction_id}>
                  {row.date} · {row.description} · {formatAmount(Math.abs(row.amount))}
                  {row.direction ? ` · ${row.direction}` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="rd-section-copy">No supporting transactions found for this commitment.</p>
          )}

          <p className="rd-section-copy">
            Compare these transactions and statement descriptors to see which charges support the selected recurring pattern.
          </p>
        </div>
      )}
    </section>
  )
}
