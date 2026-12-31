import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatPercent, parseRegressionMetrics } from '../src/components/evaluationMetrics.ts'

const payload = {
  evaluated_transactions: 56,
  true_positives: 45,
  false_positives: 0,
  false_negatives: 0,
  true_negatives: 11,
  precision: 1.0,
  recall: 1.0,
  f1_score: 1.0,
  accuracy: 1.0,
  errors: [],
  data_mode: 'synthetic',
}

test('accepts the /api/evaluation regression payload', () => {
  assert.deepEqual(parseRegressionMetrics(payload), {
    evaluated_transactions: 56,
    true_positives: 45,
    false_positives: 0,
    false_negatives: 0,
    true_negatives: 11,
    precision: 1,
    recall: 1,
    f1_score: 1,
    accuracy: 1,
    data_mode: 'synthetic',
  })
})

test('rejects malformed or incomplete regression payloads', () => {
  assert.equal(parseRegressionMetrics(null), null)
  assert.equal(parseRegressionMetrics([]), null)
  for (const field of ['evaluated_transactions', 'precision', 'recall', 'f1_score', 'accuracy']) {
    assert.equal(parseRegressionMetrics({ ...payload, [field]: undefined }), null)
  }
  assert.equal(parseRegressionMetrics({ ...payload, evaluated_transactions: '56' }), null)
  assert.equal(parseRegressionMetrics({ ...payload, precision: Number.NaN }), null)
  assert.equal(parseRegressionMetrics({ ...payload, data_mode: 7 }), null)
})

test('formats percentages and unavailable values calmly', () => {
  assert.equal(formatPercent(0.8), '80.0%')
  assert.equal(formatPercent(0.6956521739130435), '69.6%')
  assert.equal(formatPercent(1), '100.0%')
  assert.equal(formatPercent(null), 'Unavailable')
})
