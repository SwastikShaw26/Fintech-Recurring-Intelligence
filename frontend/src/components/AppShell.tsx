import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Bell, Home, LogIn, LogOut, Menu, Search, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  NAV_GROUP_LABELS,
  NAV_GROUP_ORDER,
  ROUTE_META,
  pageLabelToRoute,
  type DataMode,
} from '../routing.ts'
import './AppShell.css'

export type Layout = 'Redesigned'
type NavItem = { name: string; icon: LucideIcon }

const DATA_MODE_META: Readonly<Record<DataMode, { label: string; className: string }>> = {
  synthetic: { label: 'Synthetic demo', className: 'mode-badge mode-badge--synthetic' },
  local: { label: 'Local app', className: 'mode-badge mode-badge--local' },
  hosted: { label: 'Hosted pilot', className: 'mode-badge mode-badge--hosted' },
} as const

export function AppShell({
  page,
  pageLabel,
  navItems,
  onNavigate,
  onGoHome,
  commitmentCount,
  reviewCount = 0,
  searchQuery = '',
  onGlobalSearch,
  privateMode,
  dataMode,
  demoMode,
  children,
}: {
  page: string
  pageLabel: string
  navItems: NavItem[]
  onNavigate: (page: string) => void
  onGoHome?: () => void
  commitmentCount: number
  reviewCount?: number
  searchQuery?: string
  onGlobalSearch?: (query: string) => void
  privateMode: boolean
  dataMode?: DataMode
  demoMode?: boolean
  layout?: Layout
  onLayoutChange?: (mode: Layout) => void
  children: ReactNode
}) {
  const { user, logout, openAuthModal } = useAuth()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeDrawerRef = useRef<HTMLButtonElement>(null)
  const profileWrapRef = useRef<HTMLDivElement>(null)
  const wasDrawerOpen = useRef(false)

  const resolvedMode: DataMode = dataMode ?? (demoMode ? 'synthetic' : 'local')
  const modeInfo = DATA_MODE_META[resolvedMode]
  const visibleItems = demoMode ? navItems.filter(item => item.name !== 'Import statement') : navItems

  const groupedNav = NAV_GROUP_ORDER.map(groupId => ({
    id: groupId,
    label: NAV_GROUP_LABELS[groupId],
    items: visibleItems.filter(item => ROUTE_META[pageLabelToRoute(item.name)].group === groupId),
  })).filter(group => group.items.length > 0)

  useEffect(() => {
    if (!drawerOpen) {
      if (wasDrawerOpen.current) {
        menuButtonRef.current?.focus()
      }
      wasDrawerOpen.current = false
      return
    }
    wasDrawerOpen.current = true
    closeDrawerRef.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setDrawerOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [drawerOpen])

  useEffect(() => {
    if (!profileOpen) return
    function handleOutside(event: MouseEvent) {
      if (profileWrapRef.current && !profileWrapRef.current.contains(event.target as Node)) {
        setProfileOpen(false)
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setProfileOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [profileOpen])

  function handleNavigate(name: string) {
    onNavigate(name)
    setDrawerOpen(false)
    setProfileOpen(false)
  }

  function handleHome() {
    setDrawerOpen(false)
    setProfileOpen(false)
    if (onGoHome) {
      onGoHome()
    } else {
      window.location.hash = '#/'
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (onGlobalSearch) {
      onGlobalSearch(searchQuery)
    }
  }

  const initials = user?.full_name ? user.full_name[0].toUpperCase() : user?.email ? user.email[0].toUpperCase() : 'U'

  return (
    <div className="app-shell redesigned-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      {drawerOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <aside
        id="workspace-sidebar"
        className={drawerOpen ? 'sidebar is-open' : 'sidebar'}
        aria-label="Workspace sidebar"
      >
        <div className="sidebar-top">
          <div className="brand">
            <button
              type="button"
              className="brand-home-button"
              aria-label="FinSight home"
              title="Back to landing page"
              onClick={handleHome}
            >
              <svg className="brand-mark-svg" width="30" height="30" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <rect width="28" height="28" rx="8" className="brand-mark-bg" />
                <path d="M9 7H20V10H12.5V13H18.5V16H12.5V21H9V7Z" className="brand-mark-fg" />
              </svg>
              <span className="brand-text-stack">
                <span className="brand-name">FinSight</span>
                <span className="brand-subtitle">Payment evidence</span>
              </span>
            </button>
          </div>
          <button
            ref={closeDrawerRef}
            type="button"
            className="icon-button sidebar-close-button"
            aria-label="Close navigation menu"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={18} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <nav className="navigation" aria-label="Main navigation">
          {groupedNav.map(group => (
            <div key={group.id} className="nav-group" role="group" aria-labelledby={`nav-group-${group.id}`}>
              <p id={`nav-group-${group.id}`} className="nav-group-label">{group.label}</p>
              <div className="nav-group-items">
                {group.items.map(({ name, icon: Icon }) => (
                  <button
                    key={name}
                    type="button"
                    className={page === name ? 'nav-item active' : 'nav-item'}
                    aria-current={page === name ? 'page' : undefined}
                    onClick={() => handleNavigate(name)}
                  >
                    <Icon size={17} strokeWidth={1.75} aria-hidden="true" />
                    <span className="nav-item-label">{name === 'Evaluation & Audit' ? 'Evaluation & audit' : name}</span>
                    {name === 'Recurring payments' && commitmentCount > 0 && (
                      <span className="nav-count tabular-nums">{commitmentCount}</span>
                    )}
                    {name === 'Review' && reviewCount > 0 && (
                      <span className="nav-count nav-count--attention tabular-nums">{reviewCount}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-auth-card">
            <div className="sidebar-mode-row">
              <span className={modeInfo.className}>
                <span
                  className={resolvedMode === 'synthetic' ? 'fm-beacon' : 'fm-beacon fm-beacon--live'}
                  aria-hidden="true"
                />
                {modeInfo.label}
              </span>
            </div>
            {user ? (
              <div className="sidebar-auth-signed-in">
                <div className="sidebar-auth-identity">
                  <div className="sidebar-auth-avatar" aria-hidden="true">{initials}</div>
                  <div className="sidebar-auth-meta">
                    <div className="sidebar-auth-name" title={user.full_name || user.email}>
                      {user.full_name || 'Account'}
                    </div>
                    <div className="sidebar-auth-email" title={user.email}>
                      {user.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="sidebar-auth-signout"
                  onClick={logout}
                >
                  <LogOut size={13} strokeWidth={1.75} aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="sidebar-auth-signed-out">
                <p className="sidebar-auth-heading">Account</p>
                <p className="sidebar-auth-copy">
                  Sign in to isolate private Aura graph records.
                </p>
                <button
                  type="button"
                  className="sidebar-auth-signin"
                  onClick={() => openAuthModal('login')}
                >
                  <LogIn size={14} strokeWidth={1.75} aria-hidden="true" />
                  Sign In / Register
                </button>
              </div>
            )}
          </div>

          <p className="sidebar-note">
            {privateMode ? 'Private workspace · This tab' : 'Demo workspace · Synthetic records'}
          </p>
        </div>
      </aside>

      <main className="main-area" id="main-content" tabIndex={-1}>
        <header className="topbar layout-topbar fm-glass-surface">
          <div className="topbar-left">
            <button
              ref={menuButtonRef}
              type="button"
              className="icon-button mobile-menu-button"
              aria-label="Toggle navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="workspace-sidebar"
              onClick={() => setDrawerOpen(open => !open)}
            >
              <Menu size={18} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <div className="topbar-title-stack">
              <strong className="topbar-page-title">{pageLabel}</strong>
              <span className="data-source">{privateMode ? 'Private statement data' : 'Synthetic transaction data'}</span>
            </div>
          </div>

          {onGlobalSearch && (
            <form className="topbar-search-form" role="search" onSubmit={handleSearchSubmit}>
              <Search size={15} strokeWidth={1.75} className="topbar-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="topbar-search-input"
                aria-label="Global workspace search"
                value={searchQuery}
                onChange={event => onGlobalSearch(event.target.value)}
                placeholder="Search transactions or merchants..."
              />
            </form>
          )}

          <div className="layout-controls">
            <button
              type="button"
              className="topbar-circle-btn"
              aria-label="Open review signals"
              title="Open review signals"
              onClick={() => handleNavigate('Review')}
            >
              <Bell size={16} strokeWidth={1.75} aria-hidden="true" />
              {reviewCount > 0 && <span className="topbar-bell-dot" aria-hidden="true" />}
            </button>

            <button
              type="button"
              className="topbar-circle-btn"
              aria-label="Home"
              title="Back to landing page"
              onClick={handleHome}
            >
              <Home size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>

            <span className={`topbar-mode-pill ${modeInfo.className}`}>
              <span
                className={resolvedMode === 'synthetic' ? 'fm-beacon' : 'fm-beacon fm-beacon--live'}
                aria-hidden="true"
              />
              {modeInfo.label}
            </span>

            <div ref={profileWrapRef} className="topbar-profile-wrap">
              {user ? (
                <>
                  <button
                    type="button"
                    className="topbar-profile-btn"
                    aria-expanded={profileOpen}
                    aria-haspopup="menu"
                    onClick={() => setProfileOpen(open => !open)}
                  >
                    <span className="topbar-profile-avatar" aria-hidden="true">{initials}</span>
                    <span className="topbar-profile-label">{user.full_name || 'Account'}</span>
                  </button>
                  {profileOpen && (
                    <div className="topbar-profile-menu" role="menu">
                      <div className="topbar-profile-meta">
                        <strong>{user.full_name || 'Account'}</strong>
                        <span>{user.email}</span>
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        className="topbar-profile-signout"
                        onClick={() => {
                          setProfileOpen(false)
                          logout()
                        }}
                      >
                        <LogOut size={14} strokeWidth={1.75} aria-hidden="true" />
                        Sign out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="topbar-profile-btn"
                  onClick={() => openAuthModal('login')}
                >
                  <span className="topbar-profile-avatar" aria-hidden="true">
                    <LogIn size={13} strokeWidth={1.75} />
                  </span>
                  <span className="topbar-profile-label">Sign in</span>
                </button>
              )}
            </div>
          </div>
        </header>
        {children}
      </main>
    </div>
  )
}
