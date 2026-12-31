import { useCallback, useEffect, useMemo, useState, createContext, useContext } from 'react'
import {
  clearStoredSession,
  readStoredSession,
  saveStoredSession,
  type AuthUser,
} from '../services/authStorage'

export type User = AuthUser

interface AuthContextType {
  user: User | null
  token: string | null
  login: (userData: User) => void
  logout: () => void
  openAuthModal: (mode?: 'login' | 'register') => void
  closeAuthModal: () => void
  isAuthModalOpen: boolean
  modalMode: 'login' | 'register'
  setModalMode: (mode: 'login' | 'register') => void
}

const AuthContext = createContext<AuthContextType | null>(null)

type Session = { user: User; token: string }

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readStoredSession(localStorage))
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [modalMode, setModalMode] = useState<'login' | 'register'>('login')
  const token = session?.token ?? null
  const user = session?.user ?? null

  const login = useCallback((userData: User) => {
    setSession({ user: userData, token: userData.token })
    saveStoredSession(localStorage, userData)
    setIsAuthModalOpen(false)
  }, [])

  const logout = useCallback(() => {
    if (token) {
      // Best effort server-side revocation; local sign-out must not depend on it.
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        keepalive: true,
      }).catch(() => undefined)
    }
    setSession(null)
    clearStoredSession(localStorage)
  }, [token])

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setModalMode(mode)
    setIsAuthModalOpen(true)
  }, [])

  const closeAuthModal = useCallback(() => setIsAuthModalOpen(false), [])

  // Verify the stored token on mount and refresh the profile from the server.
  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let active = true
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async response => {
        if (!active) return
        if (response.status === 401 || response.status === 403) {
          clearStoredSession(localStorage)
          setSession(current => current?.token === token ? null : current)
          return
        }
        if (!response.ok) return
        const profile: unknown = await response.json()
        if (!active || !profile || typeof profile !== 'object') return
        const data = profile as Record<string, unknown>
        if (
          typeof data.user_id !== 'string'
          || typeof data.email !== 'string'
          || typeof data.full_name !== 'string'
        ) return
        const nextUser: User = {
          user_id: data.user_id,
          email: data.email,
          full_name: data.full_name,
          token,
        }
        saveStoredSession(localStorage, nextUser)
        setSession(current => current?.token === token ? { token, user: nextUser } : current)
      })
      .catch(() => {
        // Network errors keep the local session; the token is rechecked on a later load.
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [token])

  const value = useMemo(() => ({
    user,
    token,
    login,
    logout,
    openAuthModal,
    closeAuthModal,
    isAuthModalOpen,
    modalMode,
    setModalMode,
  }), [user, token, login, logout, openAuthModal, closeAuthModal, isAuthModalOpen, modalMode])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- co-located hook export for AuthProvider
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
