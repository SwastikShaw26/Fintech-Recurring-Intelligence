import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterTransactions, transactionsCsv } from '../src/components/transactionsExport.ts'

const rows = [
  {
    transaction_id: 'TXN-1', date: '2026-07-13', description: 'SAFEVAULT PLAN', amount: 499,
    direction: 'debit', payment_method: 'UPI AutoPay', review_required: true, review_reason: 'Amount changed',
  },
  {
    transaction_id: 'TXN-2', date: '2026-07-12', description: 'STREAMBEE, "PLUS"', amount: 199,
    direction: 'debit', payment_method: 'card', refund_status: 'matched_debit',
  },
  {
    transaction_id: 'TXN-3', date: '2026-07-01', description: '=REFUND', amount: 99,
    direction: 'credit', payment_method: '',
  },
]

test('filters visible transactions by direction, flagged state and search term', () => {
  assert.equal(filterTransactions(rows, { search: '', direction: 'all', flaggedOnly: false }).length, 3)
  assert.deepEqual(
    filterTransactions(rows, { search: '', direction: 'credit', flaggedOnly: false }).map(row => row.transaction_id),
    ['TXN-3'],
  )
  assert.deepEqual(
    filterTransactions(rows, { search: '', direction: 'all', flaggedOnly: true }).map(row => row.transaction_id),
    ['TXN-1', 'TXN-2'],
  )
  assert.deepEqual(
    filterTransactions(rows, { search: 'safe', direction: 'all', flaggedOnly: false }).map(row => row.transaction_id),
    ['TXN-1'],
  )
  assert.deepEqual(
    filterTransactions(rows, { search: 'safe', direction: 'credit', flaggedOnly: false }),
    [],
  )
})

test('exports the visible rows with useful fields and safe CSV escaping', () => {
  const csv = transactionsCsv(rows)
  assert.match(csv, /^\ufeff?Date,Description,Amount,Direction,Payment method,Review\r\n/)
  const lines = csv.trimEnd().split('\r\n')
  assert.equal(lines[0], 'Date,Description,Amount,Direction,Payment method,Review')
  assert.equal(lines[1], '2026-07-13,SAFEVAULT PLAN,499,debit,UPI AutoPay,Review')
  assert.equal(lines[2], '2026-07-12,"STREAMBEE, ""PLUS""",199,debit,card,Possible refunded debit')
  assert.equal(lines[3], "2026-07-01,'=REFUND,99,credit,,", 'formula-like leading characters are neutralized')
})

test('handles an empty visible selection gracefully', () => {
  assert.equal(transactionsCsv([]), 'Date,Description,Amount,Direction,Payment method,Review\r\n')
})
