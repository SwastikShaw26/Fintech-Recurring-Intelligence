type AnyRecord = Record<string, unknown>
export type DirectionFilter = 'all' | 'debit' | 'credit'
export type TransactionFilters = {
  search: string
  direction: DirectionFilter
  flaggedOnly: boolean
}

function valueFor(item: AnyRecord, keys: string[], fallback: unknown = '') {
  for (const key of keys) {
    if (item[key] !== undefined && item[key] !== null) return item[key]
  }
  return fallback
}

export function filterTransactions(transactions: AnyRecord[], filters: TransactionFilters) {
  const term = filters.search.toLowerCase()
  return transactions.filter((tx) => {
    if (filters.direction !== 'all' && String(tx.direction ?? 'debit').toLowerCase() !== filters.direction) {
      return false
    }
    if (filters.flaggedOnly && !tx.review_required && !tx.refund_status) {
      return false
    }
    if (!filters.search.trim()) return true
    return Object.values(tx).some((value) => String(value ?? '').toLowerCase().includes(term))
  })
}

function csvText(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value)
  const prefixed = /^[\t\r\n]|^\s*[=+\-@]/.test(text) ? "'" + text : text
  return /[,"\r\n]/.test(prefixed) ? '"' + prefixed.replaceAll('"', '""') + '"' : prefixed
}

function reviewLabel(item: AnyRecord) {
  const labels: string[] = []
  if (item.refund_status === 'matched_credit') labels.push('Possible refund')
  else if (item.refund_status === 'matched_debit') labels.push('Possible refunded debit')
  else if (item.refund_status === 'review') labels.push('Review refund credit')
  if (item.review_required) labels.push('Review')
  return labels.join('; ')
}

function amountText(item: AnyRecord) {
  const value = valueFor(item, ['amount'], 0)
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  const text = String(value).trim()
  return /^-?\d+(\.\d+)?$/.test(text) ? text : ''
}

export function transactionsCsv(rows: AnyRecord[]) {
  const lines = ['Date,Description,Amount,Direction,Payment method,Review']
  for (const row of rows) {
    lines.push([
      csvText(valueFor(row, ['date', 'transaction_date'])),
      csvText(valueFor(row, ['description', 'merchant', 'normalized_description'], 'Unknown')),
      amountText(row),
      csvText(String(valueFor(row, ['direction'], 'debit')).toLowerCase()),
      csvText(valueFor(row, ['payment_method', 'method'])),
      csvText(reviewLabel(row)),
    ].join(','))
  }
  return lines.join('\r\n') + '\r\n'
}
