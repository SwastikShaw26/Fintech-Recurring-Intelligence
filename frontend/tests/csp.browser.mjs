import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(process.env.FINSIGHT_PLAYWRIGHT
  ? pathToFileURL(process.env.FINSIGHT_PLAYWRIGHT).href : 'playwright')
const browser = await chromium.launch({ executablePath: process.env.FINSIGHT_CHROME })
const origin = process.env.FINSIGHT_SMOKE_ORIGIN ?? 'http://127.0.0.1:8000'

function parseCsp(policy) {
  return Object.fromEntries(policy.split(';').map(part => part.trim()).filter(Boolean).map(part => {
    const [directive, ...value] = part.split(' ')
    return [directive, value.join(' ')]
  }))
}

const root = await fetch(`${origin}/`)
const policy = root.headers.get('content-security-policy')
assert.ok(policy, 'the served document must carry a Content-Security-Policy header')
const directives = parseCsp(policy)
assert.equal(directives['script-src'], "'self'", 'script-src must not need unsafe-inline or unsafe-eval')
assert.equal(directives['style-src'], "'self'", 'style-src must not need unsafe-inline')
assert.equal(directives['default-src'], "'self'")
assert.equal(directives['object-src'], "'none'")
assert.equal(directives['base-uri'], "'self'")
assert.equal(directives['form-action'], "'self'")
assert.equal(directives['frame-ancestors'], "'none'")
assert.ok(!policy.includes('unsafe-inline'))
assert.ok(!policy.includes('unsafe-eval'))

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  const cspLogs = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) cspLogs.push(message.text())
  })
  await page.addInitScript(() => {
    window.__cspViolations = []
    document.addEventListener('securitypolicyviolation', event => {
      window.__cspViolations.push(`${event.violatedDirective} ${event.blockedURI}`)
    })
  })

  const routes = [
    ['', 'The Art of Clarity.'],
    ['overview', 'Recurring charges in your history.'],
    ['recurring', 'Patterns found in your transactions.'],
    ['transactions', 'Transaction history'],
    ['forecast', 'What could be due next?'],
    ['review', 'Which charges need a closer look?'],
    ['evaluation', 'How the detector performed'],
    ['ask', 'What does your statement show?'],
    ['import', 'Private statement workspace'],
  ]
  for (const [route, heading] of routes) {
    await page.goto(`${origin}/#/${route ? 'app/' + route : ''}`)
    await page.getByRole('heading', { name: new RegExp(heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().waitFor()
    await page.waitForTimeout(900)
    const violations = await page.evaluate(() => window.__cspViolations ?? [])
    assert.deepEqual(violations, [], `${route || 'landing'} reported CSP violations`)
  }

  // GSAP animation and React inline styles still apply under the strict policy.
  await page.goto(`${origin}/#/app/evaluation`)
  await page.getByRole('heading', { name: 'Adversarial benchmark' }).waitFor()
  await page.waitForTimeout(1200)
  const fill = page.locator('.benchmark-case-fill').first()
  const fillWidth = await fill.evaluate(element => ({
    inline: element.style.width,
    computed: getComputedStyle(element).width,
  }))
  assert.match(fillWidth.inline, /^\d+(\.\d+)?%$/)
  assert.notEqual(fillWidth.computed, 'auto')
  assert.ok(parseFloat(fillWidth.computed) > 0)

  // The lazy Three.js shield chunk loads inside the revocation tracker.
  await page.goto(`${origin}/#/app/recurring`)
  await page.getByRole('button', { name: /^View / }).first().click()
  await page.locator('.revocation-tracker-card').waitFor()
  await page.locator('.webgl-shield-canvas').waitFor()
  await page.waitForTimeout(1200)
  const shield = await page.locator('.webgl-shield-container').first().evaluate(element => ({
    canvas: Boolean(element.querySelector('canvas')),
    fallback: Boolean(element.querySelector('.shield-fallback')),
  }))
  assert.ok(shield.canvas || shield.fallback, 'the WebGL shield must render or fall back without CSP errors')

  // Review signal rings use React inline conic-gradient styles.
  await page.goto(`${origin}/#/app/review`)
  const ring = page.locator('.alert-progress-ring').first()
  await ring.waitFor()
  const ringStyle = await ring.evaluate(element => element.getAttribute('style') ?? '')
  assert.match(ringStyle, /conic-gradient/)

  const violations = await page.evaluate(() => window.__cspViolations ?? [])
  assert.deepEqual(violations, [])
  assert.deepEqual(cspLogs, [])
  assert.deepEqual(errors, [])
  console.log('PASS: strict CSP (no unsafe-inline/unsafe-eval) works across all pages, GSAP, React inline styles and the Three.js shield')
} finally {
  await browser.close()
}
