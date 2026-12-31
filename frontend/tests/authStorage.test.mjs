import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  clearStoredSession,
  readStoredSession,
  saveStoredSession,
} from '../src/services/authStorage.ts'

function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)) },
    removeItem: key => { data.delete(key) },
    dump: () => Object.fromEntries(data),
  }
}

const profile = { user_id: 'usr_1', email: 'analyst@example.com', full_name: 'Analyst' }

test('saves and restores a session with the token only in the token key', () => {
  const storage = createStorage()
  const user = { ...profile, token: 'signed-token' }
  assert.equal(saveStoredSession(storage, user), true)
  assert.equal(storage.getItem(AUTH_TOKEN_KEY), 'signed-token')
  assert.deepEqual(JSON.parse(storage.getItem(AUTH_USER_KEY)), profile)
  assert.deepEqual(readStoredSession(storage), { token: 'signed-token', user })
  assert.deepEqual(Object.keys(storage.dump()).sort(), [AUTH_TOKEN_KEY, AUTH_USER_KEY].sort())
})

test('accepts legacy records whose profile copy also embeds the same token', () => {
  const storage = createStorage({
    [AUTH_TOKEN_KEY]: 'legacy-token',
    [AUTH_USER_KEY]: JSON.stringify({ ...profile, token: 'legacy-token' }),
  })
  assert.deepEqual(readStoredSession(storage), { token: 'legacy-token', user: { ...profile, token: 'legacy-token' } })
})

test('clears incomplete, malformed, invalid or conflicting stored sessions', () => {
  const cases = [
    { [AUTH_TOKEN_KEY]: 'token-only' },
    { [AUTH_USER_KEY]: JSON.stringify(profile) },
    { [AUTH_TOKEN_KEY]: 'token', [AUTH_USER_KEY]: '{not json' },
    { [AUTH_TOKEN_KEY]: 'token', [AUTH_USER_KEY]: JSON.stringify({ ...profile, email: 4 }) },
    { [AUTH_TOKEN_KEY]: 'token', [AUTH_USER_KEY]: JSON.stringify({ ...profile, user_id: '' }) },
    { [AUTH_TOKEN_KEY]: 'token', [AUTH_USER_KEY]: JSON.stringify([]) },
    {
      [AUTH_TOKEN_KEY]: 'new-token',
      [AUTH_USER_KEY]: JSON.stringify({ ...profile, token: 'old-token' }),
    },
  ]
  for (const initial of cases) {
    const storage = createStorage(initial)
    assert.equal(readStoredSession(storage), null)
    assert.deepEqual(storage.dump(), {})
  }
})

test('storage failures never throw and do not break the in-memory session', () => {
  const throwing = {
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('quota') },
    removeItem() { throw new Error('blocked') },
  }
  assert.equal(readStoredSession(throwing), null)
  assert.equal(saveStoredSession(throwing, { ...profile, token: 'token' }), false)
  assert.doesNotThrow(() => clearStoredSession(throwing))

  const partial = {
    getItem: () => null,
    setItem(key) { if (key === AUTH_USER_KEY) throw new Error('quota') },
    removeItem: () => {},
  }
  assert.equal(saveStoredSession(partial, { ...profile, token: 'token' }), false)
})
