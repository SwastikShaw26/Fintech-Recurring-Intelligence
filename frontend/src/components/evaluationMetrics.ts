export type RegressionMetrics = {
  evaluated_transactions: number
  true_positives: number
  false_positives: number
  false_negatives: number
  true_negatives: number
  precision: number
  recall: number
  f1_score: number
  accuracy: number
  data_mode?: string
}

const numericFields = [
  'evaluated_transactions',
  'true_positives',
  'false_positives',
  'false_negatives',
  'true_negatives',
  'precision',
  'recall',
  'f1_score',
  'accuracy',
] as const

export function parseRegressionMetrics(payload: unknown): RegressionMetrics | null {
  if (!payload || typeof payload !== 'object') return null
  const row = payload as Record<string, unknown>
  for (const field of numericFields) {
    if (typeof row[field] !== 'number' || !Number.isFinite(row[field] as number)) return null
  }
  if (row.data_mode !== undefined && typeof row.data_mode !== 'string') return null
  return {
    evaluated_transactions: row.evaluated_transactions as number,
    true_positives: row.true_positives as number,
    false_positives: row.false_positives as number,
    false_negatives: row.false_negatives as number,
    true_negatives: row.true_negatives as number,
    precision: row.precision as number,
    recall: row.recall as number,
    f1_score: row.f1_score as number,
    accuracy: row.accuracy as number,
    data_mode: typeof row.data_mode === 'string' ? row.data_mode : undefined,
  }
}

export function formatPercent(value: number | null) {
  return value === null ? 'Unavailable' : (value * 100).toFixed(1) + '%'
}
