import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(process.env.FINSIGHT_PLAYWRIGHT
  ? pathToFileURL(process.env.FINSIGHT_PLAYWRIGHT).href : 'playwright')
const browser = await chromium.launch({ executablePath: process.env.FINSIGHT_CHROME })
const origin = process.env.FINSIGHT_SMOKE_ORIGIN ?? 'http://127.0.0.1:8000'

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field.endsWith('\r') ? field.slice(0, -1) : field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field.length || row.length) {
    row.push(field.endsWith('\r') ? field.slice(0, -1) : field)
    rows.push(row)
  }
  return rows
}

try {
  const response = await fetch(`${origin}/api/transactions?limit=1000`)
  assert.equal(response.status, 200)
  const apiRows = (await response.json()).items
  assert.ok(apiRows.length > 0)

  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/#/app/transactions`)
  await page.getByRole('heading', { name: 'All transactions', exact: true }).waitFor()
  const tableRows = page.locator('.transaction-table tbody tr')
  await tableRows.first().waitFor()
  const exportButton = page.getByRole('button', { name: 'Export CSV', exact: true })

  async function waitForVisibleCount(count) {
    await page.waitForFunction(expected => document.querySelectorAll('.transaction-table tbody tr').length === expected, count)
  }

  async function downloadVisible() {
    const pending = page.waitForEvent('download')
    await exportButton.click()
    const download = await pending
    assert.equal(download.suggestedFilename(), 'finsight-transactions.csv')
    const text = await readFile(await download.path(), 'utf8')
    const parsed = parseCsv(text.replace(/^\ufeff/, ''))
    assert.equal(parsed[0].join(','), 'Date,Description,Amount,Direction,Payment method,Review')
    return parsed.slice(1)
  }

  async function visibleDescriptions() {
    return tableRows.locator('.tx-desc').allInnerTexts()
  }

  // All rows match the API and the rendered table.
  assert.equal(await tableRows.count(), apiRows.length)
  const allRows = await downloadVisible()
  assert.equal(allRows.length, apiRows.length)
  assert.deepEqual(allRows.map(row => row[1]), apiRows.map(row => row.description))
  assert.deepEqual(allRows.map(row => row[0]), apiRows.map(row => row.date))
  assert.deepEqual(allRows.map(row => row[3]), apiRows.map(row => String(row.direction ?? 'debit').toLowerCase()))

  // Debits filter.
  const debitExpected = apiRows.filter(row => String(row.direction ?? 'debit').toLowerCase() === 'debit')
  await page.getByRole('group', { name: 'Filter by direction' }).getByRole('button', { name: 'Debits', exact: true }).click()
  await waitForVisibleCount(debitExpected.length)
  const debitRows = await downloadVisible()
  assert.equal(debitRows.length, debitExpected.length)
  assert.ok(debitRows.every(row => row[3] === 'debit'))
  assert.deepEqual(debitRows.map(row => row[1]), await visibleDescriptions())

  // Credits filter.
  const creditExpected = apiRows.filter(row => String(row.direction ?? '').toLowerCase() === 'credit')
  await page.getByRole('group', { name: 'Filter by direction' }).getByRole('button', { name: 'Credits', exact: true }).click()
  await waitForVisibleCount(creditExpected.length)
  const creditRows = await downloadVisible()
  assert.equal(creditRows.length, creditExpected.length)
  assert.ok(creditRows.every(row => row[3] === 'credit'))
  assert.deepEqual(creditRows.map(row => row[1]), await visibleDescriptions())

  // Needs review filter.
  const flaggedExpected = apiRows.filter(row => Boolean(row.review_required || row.refund_status))
  await page.getByRole('group', { name: 'Filter by direction' }).getByRole('button', { name: 'All', exact: true }).click()
  await page.getByRole('button', { name: 'Needs review', exact: true }).click()
  await waitForVisibleCount(flaggedExpected.length)
  const flaggedRows = await downloadVisible()
  assert.equal(flaggedRows.length, flaggedExpected.length)
  assert.ok(flaggedRows.every(row => row[5].length > 0), 'every flagged row carries a review label')

  // Search filter and combined search + direction.
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click()
  await waitForVisibleCount(apiRows.length)
  const search = 'SAFEVAULT'
  const searchExpected = apiRows.filter(row => Object.values(row).some(value => String(value ?? '').toLowerCase().includes(search.toLowerCase())))
  assert.ok(searchExpected.length > 0)
  await page.getByLabel('Search transactions').fill(search)
  await waitForVisibleCount(searchExpected.length)
  const searchRows = await downloadVisible()
  assert.equal(searchRows.length, searchExpected.length)
  assert.deepEqual(searchRows.map(row => row[1]), await visibleDescriptions())
  assert.ok(searchRows.some(row => row[1].includes(search)))

  const combinedExpected = searchExpected.filter(row => String(row.direction ?? 'debit').toLowerCase() === 'debit')
  await page.getByRole('group', { name: 'Filter by direction' }).getByRole('button', { name: 'Debits', exact: true }).click()
  await waitForVisibleCount(combinedExpected.length)
  const combinedRows = await downloadVisible()
  assert.equal(combinedRows.length, combinedExpected.length)
  assert.ok(combinedRows.every(row => row[3] === 'debit' && row[1].includes(search)))

  // Empty results disable export and keep the empty state.
  await page.getByLabel('Search transactions').fill('no-such-transaction-xyz')
  await page.getByText('No transactions match this search.', { exact: true }).waitFor()
  assert.equal(await exportButton.isDisabled(), true)
  assert.equal(await exportButton.getAttribute('title'), 'No visible transactions to export')
  assert.equal(await tableRows.count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS: transactions CSV export follows search, direction and review filters with empty-result handling')
} finally {
  await browser.close()
}
