import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(process.env.FINSIGHT_PLAYWRIGHT
  ? pathToFileURL(process.env.FINSIGHT_PLAYWRIGHT).href : 'playwright')
const browser = await chromium.launch({ executablePath: process.env.FINSIGHT_CHROME })
const origin = process.env.FINSIGHT_SMOKE_ORIGIN ?? 'http://127.0.0.1:8000'

try {
  const response = await fetch(`${origin}/api/evaluation`)
  assert.equal(response.status, 200)
  const apiMetrics = await response.json()

  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/#/app/evaluation`)
  await page.getByRole('heading', { name: 'Challenge benchmark vs. synthetic regression check' }).waitFor()

  const overview = page.locator('.evaluation-overview')
  assert.match(await overview.innerText(), /not interchangeable/)

  const staticCard = overview.locator('.evaluation-card').filter({ hasText: 'Static challenge benchmark' })
  const staticText = await staticCard.innerText()
  assert.match(staticText, /Synthetic challenge suite v1/)
  assert.match(staticText, /Labelled debits\s*32/)
  assert.match(staticText, /Precision\s*80\.0%/)
  assert.match(staticText, /Recall\s*69\.6%/)
  assert.match(staticText, /F1 score\s*74\.4%/)
  assert.match(staticText, /TP 16 · FP 4 · TN 5 · FN 7/)
  assert.match(staticText, /32 labelled debit examples, not real-world accuracy/)

  const liveCard = overview.locator('.evaluation-card').filter({ hasText: 'Live regression check' })
  await liveCard.getByText('Evaluated transactions').waitFor()
  const liveText = await liveCard.innerText()
  assert.match(liveText, new RegExp(`Evaluated transactions\\s*${apiMetrics.evaluated_transactions}`))
  assert.match(liveText, new RegExp(`Precision\\s*${(apiMetrics.precision * 100).toFixed(1)}%`))
  assert.match(liveText, new RegExp(`Recall\\s*${(apiMetrics.recall * 100).toFixed(1)}%`))
  assert.match(liveText, new RegExp(`F1 score\\s*${(apiMetrics.f1_score * 100).toFixed(1)}%`))
  assert.match(liveText, /TP 45 · FP 0 · TN 11 · FN 0/)
  assert.match(liveText, /56-transaction regression set is separate from the 32-example challenge suite/)
  assert.notEqual(apiMetrics.evaluated_transactions, 32)

  // The preserved static benchmark explorer still works below the comparison.
  await page.getByRole('button', { name: 'False positives 4' }).click()
  assert.equal(await page.locator('.benchmark-row').count(), 4)
  assert.match(await page.locator('.benchmark-method').innerText(), /32 labeled debits/)
  assert.match(await page.locator('.benchmark-method').innerText(), /Fixture fingerprint/)

  // If the live regression endpoint is unavailable, the static benchmark still renders.
  const offline = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } })
  offline.setDefaultTimeout(8000)
  await offline.route('**/api/evaluation', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ detail: 'unavailable' }),
  }))
  await offline.goto(`${origin}/#/app/evaluation`)
  const offlineLive = offline.locator('.evaluation-card').filter({ hasText: 'Live regression check' })
  await offlineLive.getByRole('alert').waitFor()
  assert.match(await offlineLive.innerText(), /Regression check unavailable: request failed \(503\)/)
  const offlineStatic = offline.locator('.evaluation-card').filter({ hasText: 'Static challenge benchmark' })
  assert.match(await offlineStatic.innerText(), /Precision\s*80\.0%/)
  assert.equal(await offline.locator('.benchmark-matrix button').count(), 4)
  await offline.close()

  assert.deepEqual(errors, [])
  console.log('PASS: evaluation page separates the 32-example static benchmark from the 56-transaction /api/evaluation regression check')
} finally {
  await browser.close()
}
