export type AuthUser = {
  user_id: string
  email: string
  full_name: string
  token: string
}

export type SessionStorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const AUTH_USER_KEY = 'finsight_user'
export const AUTH_TOKEN_KEY = 'finsight_token'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function clearStoredSession(storage: SessionStorageLike): void {
  try {
    storage.removeItem(AUTH_USER_KEY)
    storage.removeItem(AUTH_TOKEN_KEY)
  } catch {
    // Browser storage can be unavailable in restricted or private contexts.
  }
}

export function readStoredSession(storage: SessionStorageLike): { user: AuthUser; token: string } | null {
  let token: string | null
  let rawUser: string | null
  try {
    token = storage.getItem(AUTH_TOKEN_KEY)
    rawUser = storage.getItem(AUTH_USER_KEY)
  } catch {
    return null
  }
  if (!token || !rawUser) {
    if (token || rawUser) clearStoredSession(storage)
    return null
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(rawUser)
  } catch {
    clearStoredSession(storage)
    return null
  }
  if (
    !isRecord(parsed)
    || typeof parsed.user_id !== 'string' || !parsed.user_id
    || typeof parsed.email !== 'string' || !parsed.email
    || typeof parsed.full_name !== 'string'
  ) {
    clearStoredSession(storage)
    return null
  }
  // Legacy records embedded the token in the profile copy too. Matching copies
  // are accepted; conflicting copies indicate a corrupted session.
  if (typeof parsed.token === 'string' && parsed.token !== token) {
    clearStoredSession(storage)
    return null
  }

  return {
    token,
    user: {
      user_id: parsed.user_id,
      email: parsed.email,
      full_name: parsed.full_name,
      token,
    },
  }
}

export function saveStoredSession(storage: SessionStorageLike, user: AuthUser): boolean {
  try {
    // The bearer token is kept in one key; the profile copy stays sanitized.
    storage.setItem(AUTH_TOKEN_KEY, user.token)
    storage.setItem(AUTH_USER_KEY, JSON.stringify({
      user_id: user.user_id,
      email: user.email,
      full_name: user.full_name,
    }))
    return true
  } catch {
    return false
  }
}
