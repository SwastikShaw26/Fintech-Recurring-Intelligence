import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { ArrowRight, Lock, Mail, ShieldCheck, User as UserIcon, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './AuthModal.css'

type AuthErrorState = {
  kind: 'validation' | 'error'
  message: string
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

export function AuthModal() {
  const { isAuthModalOpen, closeAuthModal, modalMode, setModalMode, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<AuthErrorState | null>(null)
  const [loading, setLoading] = useState(false)

  const titleId = useId()
  const descId = useId()
  const fullNameId = useId()
  const emailId = useId()
  const passwordId = useId()
  const passwordHintId = useId()

  const dialogRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLElement | null>(null)
  const firstFieldRef = useRef<HTMLInputElement | null>(null)
  const emailFieldRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!isAuthModalOpen) return

    triggerRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const frame = window.requestAnimationFrame(() => {
      const target = modalMode === 'register' ? firstFieldRef.current : emailFieldRef.current
      if (target) {
        target.focus()
      } else {
        dialogRef.current?.focus()
      }
    })

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setShowPassword(false)
        closeAuthModal()
        return
      }

      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter(element => element.getClientRects().length > 0)

      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    // Capture phase prevents Escape from closing an underlying mobile drawer simultaneously.
    window.addEventListener('keydown', handleKeyDown, true)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', handleKeyDown, true)
      document.body.style.overflow = previousOverflow
      const trigger = triggerRef.current
      triggerRef.current = null
      if (trigger && trigger.isConnected) {
        trigger.focus()
      }
    }
  }, [isAuthModalOpen, closeAuthModal, modalMode])

  if (!isAuthModalOpen) return null

  function handleClose() {
    setError(null)
    setShowPassword(false)
    closeAuthModal()
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) {
      handleClose()
    }
  }

  function switchMode(nextMode: 'login' | 'register') {
    if (modalMode === nextMode) return
    setError(null)
    setShowPassword(false)
    setModalMode(nextMode)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setLoading(true)

    const endpoint = modalMode === 'login' ? '/api/auth/login' : '/api/auth/register'
    const payload = modalMode === 'login'
      ? { email, password }
      : { email, password, full_name: fullName }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        const detail = typeof data?.detail === 'string'
          ? data.detail
          : 'Authentication failed. Please check your credentials.'
        setError({
          kind: res.status === 400 || res.status === 422 ? 'validation' : 'error',
          message: detail,
        })
        return
      }
      setShowPassword(false)
      login(data)
    } catch (err: unknown) {
      const isNetworkFailure = err instanceof TypeError
        || (err instanceof Error && /failed to fetch|networkerror|load failed/i.test(err.message))
      setError({
        kind: 'error',
        message: isNetworkFailure
          ? 'Unable to reach the authentication server. Check your connection and try again.'
          : err instanceof Error
            ? err.message
            : 'An unexpected error occurred.',
      })
    } finally {
      setLoading(false)
    }
  }

  const isRegister = modalMode === 'register'
  const isValidationError = error?.kind === 'validation'

  return (
    <div className="auth-modal-backdrop" onMouseDown={handleBackdropClick}>
      <div
        ref={dialogRef}
        className="auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <div className="auth-modal-header">
          <div className="auth-modal-heading">
            <div className="auth-modal-badge" aria-hidden="true">
              <ShieldCheck size={20} strokeWidth={1.75} />
            </div>
            <div>
              <h2 id={titleId} className="auth-modal-title">
                {isRegister ? 'Create an Account' : 'Sign in to FinSight'}
              </h2>
              <p id={descId} className="auth-modal-subtitle">
                {isRegister
                  ? 'Isolate your commitments into your own private Aura graph'
                  : 'Access your private Neo4j financial graph'}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="auth-modal-close"
            aria-label="Close sign-in dialog"
            onClick={handleClose}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="auth-modal-body">
          <div className="auth-modal-tabs" role="tablist" aria-label="Account access mode">
            <button
              type="button"
              role="tab"
              aria-selected={!isRegister}
              className="auth-modal-tab"
              onClick={() => switchMode('login')}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isRegister}
              className="auth-modal-tab"
              onClick={() => switchMode('register')}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className={`status-banner auth-modal-banner ${
                isValidationError ? 'status-banner--validation' : 'status-banner--error'
              }`}
            >
              {error.message}
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} aria-busy={loading}>
            {isRegister && (
              <div className="auth-field">
                <label htmlFor={fullNameId} className="auth-label">Full Name</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon" aria-hidden="true">
                    <UserIcon size={16} strokeWidth={1.75} />
                  </span>
                  <input
                    ref={firstFieldRef}
                    id={fullNameId}
                    type="text"
                    className="auth-input"
                    autoComplete="name"
                    required
                    aria-invalid={isValidationError ? true : undefined}
                    placeholder="Your full name"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="auth-field">
              <label htmlFor={emailId} className="auth-label">Email Address</label>
              <div className="auth-input-wrap">
                <span className="auth-input-icon" aria-hidden="true">
                  <Mail size={16} strokeWidth={1.75} />
                </span>
                <input
                  ref={emailFieldRef}
                  id={emailId}
                  type="email"
                  inputMode="email"
                  className="auth-input"
                  autoComplete="email"
                  required
                  aria-invalid={isValidationError ? true : undefined}
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor={passwordId} className="auth-label">Password</label>
              <div className="auth-input-wrap auth-password-wrap">
                <span className="auth-input-icon" aria-hidden="true">
                  <Lock size={16} strokeWidth={1.75} />
                </span>
                <input
                  id={passwordId}
                  type={showPassword ? 'text' : 'password'}
                  className="auth-input"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  minLength={isRegister ? 10 : undefined}
                  maxLength={128}
                  aria-describedby={isRegister ? passwordHintId : undefined}
                  aria-invalid={isValidationError ? true : undefined}
                  placeholder={isRegister ? 'At least 10 characters' : 'Enter your password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(current => !current)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {isRegister && (
                <p id={passwordHintId} className="auth-field-hint">
                  Use at least 10 characters and avoid common passwords.
                </p>
              )}
            </div>

            <span className="visually-hidden" aria-live="polite">
              {loading ? (isRegister ? 'Creating account...' : 'Signing in...') : ''}
            </span>

            <button type="submit" className="auth-submit" disabled={loading}>
              {loading && <span className="auth-spinner" aria-hidden="true" />}
              <span>
                {loading
                  ? (isRegister ? 'Creating account...' : 'Signing in...')
                  : (isRegister ? 'Create Account' : 'Sign In')}
              </span>
              {!loading && <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />}
            </button>
          </form>
        </div>

        <div className="auth-modal-footer">
          <p className="auth-scope-note">
            Account sign-in uses FinSight&apos;s user auth service and is separate from browser-local
            CSV preview and Hosted pilot operator credentials.
          </p>
        </div>
      </div>
    </div>
  )
}
