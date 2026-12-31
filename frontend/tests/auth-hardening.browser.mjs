import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(process.env.FINSIGHT_PLAYWRIGHT
  ? pathToFileURL(process.env.FINSIGHT_PLAYWRIGHT).href : 'playwright')
const browser = await chromium.launch({ executablePath: process.env.FINSIGHT_CHROME })
const origin = process.env.FINSIGHT_SMOKE_ORIGIN ?? 'http://127.0.0.1:8000'

async function readSession(page) {
  return page.evaluate(() => ({
    token: localStorage.getItem('finsight_token'),
    user: localStorage.getItem('finsight_user'),
  }))
}

async function waitForMeStatus(token, expected) {
  const deadline = Date.now() + 4000
  let status = 0
  while (Date.now() < deadline) {
    const response = await fetch(`${origin}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
    status = response.status
    if (status === expected) return status
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  return status
}

try {
  const unique = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
  const email = `audit-${unique}@example.com`
  const password = 'Strong-Audit-Pass-42'
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${origin}/#/app/overview`)
  await page.getByRole('button', { name: 'Sign In / Register' }).waitFor()

  // Register from the modal and verify the sanitized local session.
  await page.getByRole('button', { name: 'Sign In / Register' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('heading', { name: 'Sign in to FinSight' }).waitFor()
  await dialog.getByRole('tab', { name: 'Create Account' }).click()
  await dialog.getByRole('heading', { name: 'Create an Account' }).waitFor()
  const passwordInput = dialog.getByRole('textbox', { name: 'Password', exact: true })
  assert.equal(await passwordInput.getAttribute('minlength'), '10')
  assert.equal(await passwordInput.getAttribute('placeholder'), 'At least 10 characters')
  await dialog.getByText('Use at least 10 characters and avoid common passwords.').waitFor()
  await dialog.getByLabel('Full Name').fill('Audit Tester')
  await dialog.getByLabel('Email Address').fill(email)
  await passwordInput.fill(password)
  await dialog.getByRole('button', { name: 'Create Account' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('.sidebar-auth-name').filter({ hasText: 'Audit Tester' }).waitFor()
  assert.equal(await page.locator('.sidebar-auth-email').innerText(), email)

  const saved = await readSession(page)
  assert.ok(saved.token && saved.token.length > 60)
  const storedUser = JSON.parse(saved.user)
  assert.equal(storedUser.email, email)
  assert.equal(storedUser.full_name, 'Audit Tester')
  assert.equal('token' in storedUser, false, 'profile copy must not duplicate the bearer token')
  const me = await fetch(`${origin}/api/auth/me`, { headers: { Authorization: `Bearer ${saved.token}` } })
  assert.equal(me.status, 200)
  assert.equal((await me.json()).email, email)

  // Reloading restores the session and refreshes the profile from /api/auth/me.
  await page.reload()
  await page.locator('.sidebar-auth-name').filter({ hasText: 'Audit Tester' }).waitFor()
  assert.equal(await page.locator('.sidebar-auth-email').innerText(), email)
  const reloaded = await readSession(page)
  assert.equal(reloaded.token, saved.token)

  // Sign out clears local state immediately and revokes the token on the server.
  await page.locator('.sidebar-auth-signout').click()
  await page.getByRole('button', { name: 'Sign In / Register' }).waitFor()
  assert.deepEqual(await readSession(page), { token: null, user: null })
  assert.equal(await waitForMeStatus(saved.token, 401), 401, 'signed-out token must be rejected by /api/auth/me')

  // A revoked session restored from storage is cleared on load without crashing.
  await page.evaluate(({ token, user }) => {
    localStorage.setItem('finsight_token', token)
    localStorage.setItem('finsight_user', user)
  }, { token: saved.token, user: saved.user })
  await page.reload()
  await page.getByRole('button', { name: 'Sign In / Register' }).waitFor()
  await page.waitForFunction(() => localStorage.getItem('finsight_token') === null && localStorage.getItem('finsight_user') === null)
  assert.deepEqual(await readSession(page), { token: null, user: null })

  // Malformed local storage is cleared instead of throwing during startup.
  await page.evaluate(() => {
    localStorage.setItem('finsight_token', 'not-a-real-token')
    localStorage.setItem('finsight_user', '{broken json')
  })
  await page.reload()
  await page.getByRole('button', { name: 'Sign In / Register' }).waitFor()
  await page.waitForFunction(() => localStorage.getItem('finsight_token') === null && localStorage.getItem('finsight_user') === null)

  // Sign in again through the modal with the hardened password.
  await page.getByRole('button', { name: 'Sign In / Register' }).click()
  await page.getByRole('dialog').getByLabel('Email Address').fill(email)
  await page.getByRole('dialog').getByRole('textbox', { name: 'Password', exact: true }).fill(password)
  await page.getByRole('dialog').getByRole('button', { name: 'Sign In' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.locator('.sidebar-auth-name').filter({ hasText: 'Audit Tester' }).waitFor()
  const second = await readSession(page)
  assert.ok(second.token)
  assert.notEqual(second.token, saved.token)
  assert.equal(await waitForMeStatus(second.token, 200), 200)
  assert.equal(await waitForMeStatus(saved.token, 401), 401)

  assert.deepEqual(errors, [])
  console.log('PASS: auth modal, sanitized localStorage session, reload validation, sign-out revocation and corrupt-storage recovery')
} finally {
  await browser.close()
}
