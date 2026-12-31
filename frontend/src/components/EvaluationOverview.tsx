import { useEffect, useState } from 'react'
import results from './benchmark-results.json'
import { formatPercent, parseRegressionMetrics, type RegressionMetrics } from './evaluationMetrics'
import './EvaluationOverview.css'

type EvaluationState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; metrics: RegressionMetrics }

const count = new Intl.NumberFormat('en-IN')

export function EvaluationOverview({ api }: { api: string }) {
  const [state, setState] = useState<EvaluationState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    async function load() {
      try {
        const response = await fetch(`${api}/api/evaluation`, { signal: controller.signal })
        if (!response.ok) throw new Error(`request failed (${response.status})`)
        const metrics = parseRegressionMetrics(await response.json())
        if (!metrics) throw new Error('unexpected response shape')
        if (active) setState({ status: 'ready', metrics })
      } catch (error) {
        if (!active || controller.signal.aborted) return
        setState({ status: 'error', message: error instanceof Error ? error.message : 'request failed' })
      }
    }
    void load()
    return () => {
      active = false
      controller.abort()
    }
  }, [api])

  return (
    <section className="evaluation-overview" aria-labelledby="evaluation-overview-title">
      <header className="evaluation-overview-header">
        <div>
          <p className="evaluation-kicker">Two separate evaluations</p>
          <h2 id="evaluation-overview-title">Challenge benchmark vs. synthetic regression check</h2>
        </div>
        <p>These results come from different datasets and answer different questions. They are not interchangeable and should not be combined or compared as one score.</p>
      </header>

      <div className="evaluation-comparison">
        <article className="evaluation-card" aria-labelledby="evaluation-static-title">
          <p className="evaluation-card-kicker">Static challenge benchmark</p>
          <h3 id="evaluation-static-title">{results.suite}</h3>
          <p>Hand-authored synthetic challenge cases designed to probe detector edge cases. The suite was written with knowledge of the detector, so it measures behavior on those cases only.</p>
          <dl className="evaluation-stats">
            <div><dt>Labelled debits</dt><dd>{results.metrics.sample_count}</dd></div>
            <div><dt>Precision</dt><dd>{formatPercent(results.metrics.precision)}</dd></div>
            <div><dt>Recall</dt><dd>{formatPercent(results.metrics.recall)}</dd></div>
            <div><dt>F1 score</dt><dd>{formatPercent(results.metrics.f1)}</dd></div>
          </dl>
          <p className="evaluation-card-note">
            {results.cases.length} scenarios · TP {results.counts.tp} · FP {results.counts.fp} · TN {results.counts.tn} · FN {results.counts.fn}.
            Scores describe these {results.metrics.sample_count} labelled debit examples, not real-world accuracy.
          </p>
        </article>

        <article className="evaluation-card" aria-labelledby="evaluation-live-title">
          <p className="evaluation-card-kicker">Live regression check · /api/evaluation</p>
          <h3 id="evaluation-live-title">Synthetic workspace regression</h3>
          <p>Reads the bundled synthetic transaction set and its stored predictions from the API. It confirms expected outputs on that fixed set, not performance on new or unseen data.</p>
          {state.status === 'loading' && <p role="status">Loading synthetic regression check…</p>}
          {state.status === 'error' && (
            <p role="alert">Regression check unavailable: {state.message}. The static benchmark below is unaffected.</p>
          )}
          {state.status === 'ready' && (
            <>
              <dl className="evaluation-stats">
                <div><dt>Evaluated transactions</dt><dd>{count.format(state.metrics.evaluated_transactions)}</dd></div>
                <div><dt>Precision</dt><dd>{formatPercent(state.metrics.precision)}</dd></div>
                <div><dt>Recall</dt><dd>{formatPercent(state.metrics.recall)}</dd></div>
                <div><dt>F1 score</dt><dd>{formatPercent(state.metrics.f1_score)}</dd></div>
              </dl>
              <p className="evaluation-card-note">
                TP {state.metrics.true_positives} · FP {state.metrics.false_positives} · TN {state.metrics.true_negatives} · FN {state.metrics.false_negatives}
                {state.metrics.data_mode ? ` · ${state.metrics.data_mode} data` : ''}.
                This {state.metrics.evaluated_transactions}-transaction regression set is separate from the {results.metrics.sample_count}-example challenge suite.
              </p>
            </>
          )}
        </article>
      </div>
    </section>
  )
}
