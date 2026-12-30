import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  Lock,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import type { AppRouteId } from '../routing.ts'
import { LandingHeroStage } from './LandingHeroStage.tsx'
import { LandingInteractiveLab, PrivacyPipelineDiagram } from './LandingSimulations.tsx'
import {
  ClosingRibbonBackdrop,
  DocCoverArt,
  EcosystemHubDiagram,
  ModuleMiniVisual,
  OrchestrationCascadeModel,
} from './LandingVisualModels.tsx'
import './LandingPage.css'

type DropdownId = 'modules' | 'capabilities' | 'resources' | 'modes'

interface ModuleCardItem {
  readonly route: AppRouteId
  readonly title: string
  readonly description: string
  readonly icon: LucideIcon
}

const REPO_URL = 'https://github.com/SwastikShaw26/Fintech-Recurring-Intelligence'

const MODULES: readonly ModuleCardItem[] = [
  { route: 'overview', title: 'Overview', description: 'Estimated obligations, milestone timeline, review flags, and interactive summary donut.', icon: LayoutDashboard },
  { route: 'recurring', title: 'Recurring payments', description: 'Compare amounts and billing cadence, open cancellation steps, and export scoped evidence.', icon: RefreshCw },
  { route: 'transactions', title: 'Transactions', description: 'Search normalized statement rows with detector review flags and refund labels.', icon: CreditCard },
  { route: 'forecast', title: 'Forecast', description: 'Inspect 30-day estimated debits, short-month slots, cash buffers, and .ics exports.', icon: CalendarDays },
  { route: 'review', title: 'Review', description: 'Inspect possible duplicate debits, sustained price shifts, and charges after a gap.', icon: Bell },
  { route: 'import', title: 'Import statement', description: 'Preview CSV locally, map columns, and review overlap before combining exports.', icon: Lock },
  { route: 'ask', title: 'Ask FinSight', description: 'Ask supported questions about loaded evidence generated from structured data.', icon: Search },
  { route: 'evaluation', title: 'Evaluation & audit', description: 'Explore synthetic challenge cases, including false positives and missed debits.', icon: ShieldCheck },
] as const

const MARQUEE_ITEMS = [
  'UPI AutoPay',
  'NACH Mandates',
  'ECS Debits',
  'Card Descriptors',
  'Bank CSV Exports',
  'IMPS / NEFT Lines',
  'Multi-Column Mapping',
  'Calendar (.ics) Export',
] as const

const CAPABILITIES = [
  { title: 'Browser-Local Preview', desc: 'Inspect CSV headers and rows inside your browser tab before submitting mapped columns.' },
  { title: 'Metadata Stripping', desc: 'Separate recognized autopay and gateway prefixes from raw descriptors for review.' },
  { title: 'Calendar Slot Fitting', desc: 'Clamp short-month and adjacent-month billing anchors accurately within ±3 posting days.' },
  { title: 'Duplicate & Gap Signals', desc: 'Flag possible duplicate charges, sustained price changes, and resumed debits after a gap.' },
  { title: 'Cash-Buffer Scenarios', desc: 'Test 30-day estimated recurring outflows against a user-entered starting balance.' },
  { title: 'Scoped Evidence Export', desc: 'Download cost summary CSV, commitment activity JSON, or redacted-by-default .ics files.' },
  { title: 'Deterministic Q&A', desc: 'Ask FinSight answers supported questions directly from structured loaded evidence.' },
  { title: 'Encrypted Hosted Snapshots', desc: 'Optional hosted pilot saves versioned AES-GCM snapshots to PostgreSQL with retention.' },
] as const

const RESOURCE_LINKS = [
  { label: 'Complete Handbook', href: `${REPO_URL}/blob/main/docs/handbook/README.md` },
  { label: 'Architecture', href: `${REPO_URL}/blob/main/docs/architecture.md` },
  { label: 'Security & Privacy', href: `${REPO_URL}/blob/main/docs/handbook/09-security-privacy.md` },
  { label: 'Testing & Debugging', href: `${REPO_URL}/blob/main/docs/handbook/07-testing-and-debugging.md` },
  { label: 'Hosted Operations', href: `${REPO_URL}/blob/main/docs/handbook/08-hosted-operations.md` },
] as const

export function LandingPage({
  demoMode,
  hostedMode,
  onNavigate,
}: {
  demoMode: boolean
  hostedMode: boolean
  onNavigate: (route: AppRouteId) => void
}) {
  const { user, openAuthModal } = useAuth()
  const [openMenu, setOpenMenu] = useState<DropdownId | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const headerRef = useRef<HTMLElement | null>(null)
  const mobileBtnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenMenu(null)
        if (mobileOpen) {
          setMobileOpen(false)
          mobileBtnRef.current?.focus()
        }
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [mobileOpen])

  function scrollTop() {
    setOpenMenu(null)
    setMobileOpen(false)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
  }

  function toggleMenu(id: DropdownId) {
    setOpenMenu(current => (current === id ? null : id))
  }

  function goModule(route: AppRouteId) {
    setOpenMenu(null)
    setMobileOpen(false)
    onNavigate(route)
  }

  return (
    <div className="lp-page">
      <a className="skip-link" href="#main-content">Skip to main content</a>

      {/* Band 1 — Clean Top Header with Accessible Dropdown Menus */}
      <header ref={headerRef} className="lp-header">
        <div className="lp-container lp-header-inner">
          <button type="button" className="lp-brand" aria-label="FinSight top" onClick={scrollTop}>
            <svg className="lp-brand-mark" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <rect width="28" height="28" rx="7" className="lp-brand-mark-bg" />
              <path d="M9 7H20V10H12.5V13H18.5V16H12.5V21H9V7Z" className="lp-brand-mark-fg" />
            </svg>
            <span className="lp-brand-text">FinSight<span className="lp-brand-dot">.</span></span>
          </button>

          <nav className="lp-nav" aria-label="Landing sections">
            <div className="lp-dropdown-wrap">
              <button
                type="button"
                className="lp-dropdown-trigger"
                aria-expanded={openMenu === 'modules'}
                aria-controls="lp-menu-modules"
                onClick={() => toggleMenu('modules')}
              >
                Modules <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {openMenu === 'modules' && (
                <div id="lp-menu-modules" className="lp-dropdown-panel lp-dropdown-grid">
                  {MODULES.map(item => {
                    const Icon = item.icon
                    const disabled = demoMode && item.route === 'import'
                    return disabled ? (
                      <div key={item.route} className="lp-dd-item is-disabled" aria-disabled="true">
                        <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                        <span><strong>{item.title}</strong><small>Disabled in demo</small></span>
                      </div>
                    ) : (
                      <button key={item.route} type="button" className="lp-dd-item" onClick={() => goModule(item.route)}>
                        <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                        <span><strong>{item.title}</strong></span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="lp-dropdown-wrap">
              <button
                type="button"
                className="lp-dropdown-trigger"
                aria-expanded={openMenu === 'capabilities'}
                aria-controls="lp-menu-capabilities"
                onClick={() => toggleMenu('capabilities')}
              >
                Capabilities <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {openMenu === 'capabilities' && (
                <div id="lp-menu-capabilities" className="lp-dropdown-panel">
                  <a href="#capabilities" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Platform Capabilities</a>
                  <a href="#interactive-lab" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Interactive Lab</a>
                  <a href="#how-it-works" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Getting Started</a>
                </div>
              )}
            </div>

            <div className="lp-dropdown-wrap">
              <button
                type="button"
                className="lp-dropdown-trigger"
                aria-expanded={openMenu === 'resources'}
                aria-controls="lp-menu-resources"
                onClick={() => toggleMenu('resources')}
              >
                Resources <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {openMenu === 'resources' && (
                <div id="lp-menu-resources" className="lp-dropdown-panel">
                  {RESOURCE_LINKS.map(link => (
                    <a
                      key={link.label}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lp-dd-link"
                      onClick={() => setOpenMenu(null)}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="lp-dropdown-wrap">
              <button
                type="button"
                className="lp-dropdown-trigger"
                aria-expanded={openMenu === 'modes'}
                aria-controls="lp-menu-modes"
                onClick={() => toggleMenu('modes')}
              >
                Modes <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {openMenu === 'modes' && (
                <div id="lp-menu-modes" className="lp-dropdown-panel">
                  <a href="#privacy-modes" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Synthetic demo</a>
                  <a href="#privacy-modes" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Local app</a>
                  <a href="#privacy-modes" className="lp-dd-link" onClick={() => setOpenMenu(null)}>Hosted pilot</a>
                </div>
              )}
            </div>
          </nav>

          <div className="lp-header-actions">
            {user ? (
              <button type="button" className="lp-login-link" onClick={() => onNavigate('overview')}>
                Workspace
              </button>
            ) : (
              <button type="button" className="lp-login-link" onClick={() => openAuthModal('login')}>
                Login
              </button>
            )}
            <button type="button" className="primary-button lp-header-btn lp-cta-pill" onClick={() => onNavigate('overview')}>
              Get Started <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              ref={mobileBtnRef}
              type="button"
              className="icon-button lp-mobile-toggle"
              aria-label="Toggle landing menu"
              aria-expanded={mobileOpen}
              aria-controls="lp-mobile-drawer"
              onClick={() => setMobileOpen(open => !open)}
            >
              {mobileOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div id="lp-mobile-drawer" className="lp-mobile-drawer">
            <div className="lp-container lp-mobile-drawer-inner">
              <div className="lp-mobile-group">
                <span className="lp-kicker">Modules</span>
                {MODULES.map(item => {
                  const disabled = demoMode && item.route === 'import'
                  return disabled ? (
                    <span key={item.route} className="lp-mobile-disabled">{item.title} (Disabled in demo)</span>
                  ) : (
                    <button key={item.route} type="button" className="lp-mobile-link" onClick={() => goModule(item.route)}>
                      {item.title}
                    </button>
                  )
                })}
              </div>
              <div className="lp-mobile-group">
                <span className="lp-kicker">Sections</span>
                <a href="#capabilities" onClick={() => setMobileOpen(false)}>Capabilities</a>
                <a href="#interactive-lab" onClick={() => setMobileOpen(false)}>Interactive Lab</a>
                <a href="#privacy-modes" onClick={() => setMobileOpen(false)}>Privacy Modes</a>
                <a href="#insights" onClick={() => setMobileOpen(false)}>Documentation</a>
                <a href="#how-it-works" onClick={() => setMobileOpen(false)}>Getting Started</a>
              </div>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Band 2 — Centered Editorial Hero + Scroll-Rotating 3D Phone + Live Flow Strip */}
        <section className="lp-hero">
          <div className="lp-container lp-hero-centered">
            <div className="lp-eyebrow-row">
              <span className="mono-meta">Recurring Payment Intelligence</span>
            </div>

            <h1 className="lp-hero-title">
              <span className="lp-hero-line-sans">The Art of Clarity.</span>
              <span className="lp-hero-line-serif">Every Charge Traced.</span>
            </h1>

            <p className="lp-hero-sub">
              One evidence-backed workspace. Turn cryptic bank statements into a traceable recurring
              ledger—with browser-local CSV preview, estimated forecasts, and cancellation guidance.
            </p>

            <div className="lp-hero-ctas">
              <button
                type="button"
                className="primary-button lp-cta-btn lp-cta-pill"
                onClick={() => onNavigate('overview')}
              >
                Explore Synthetic Demo <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {demoMode ? (
                <span className="mode-badge mode-badge--synthetic">
                  Synthetic demo profile · Private CSV import disabled
                </span>
              ) : (
                <button
                  type="button"
                  className="secondary-button lp-cta-btn lp-cta-pill"
                  onClick={() => onNavigate('import')}
                >
                  Import a CSV
                </button>
              )}
            </div>
          </div>

          <LandingHeroStage />
          {hostedMode && (
            <div className="lp-hero-hosted-note">
              <span className="mode-badge mode-badge--hosted">Hosted pilot environment</span>
            </div>
          )}

          {/* Compact horizontal statement-pipeline strip */}
          <div className="lp-container lp-flow-wrap">
            <div className="lp-flow-strip" aria-label="Illustrative statement pipeline">
              <div className="lp-flow-node">
                <span className="lp-flow-kicker">Statement Row</span>
                <strong className="tabular-nums">₹649.00</strong>
              </div>
              <ArrowRight size={16} className="lp-flow-arrow" aria-hidden="true" />
              <div className="lp-flow-node">
                <span className="lp-flow-kicker">Metadata Stripped</span>
                <span className="mono-meta">UPI/AUTOPAY</span>
              </div>
              <ArrowRight size={16} className="lp-flow-arrow" aria-hidden="true" />
              <div className="lp-flow-node">
                <span className="lp-flow-kicker">Pattern Inferred</span>
                <span className="badge-inferred">Monthly</span>
              </div>
              <ArrowRight size={16} className="lp-flow-arrow" aria-hidden="true" />
              <div className="lp-flow-node">
                <span className="lp-flow-kicker">Evidence Ledger</span>
                <span className="badge-confirmed">Linked to 4 debits</span>
              </div>
            </div>
          </div>
        </section>

        {/* Band 3 — Statement Formats & Rails Marquee Strip */}
        <section className="lp-marquee-band" aria-label="Works with statement formats and rails">
          <div className="lp-container">
            <p className="lp-marquee-label">Works with statement formats &amp; rails</p>
          </div>
          <div className="lp-marquee-viewport">
            <div className="lp-marquee-track">
              {MARQUEE_ITEMS.map(item => (
                <span key={item} className="lp-marquee-pill">{item}</span>
              ))}
              {MARQUEE_ITEMS.map(item => (
                <span key={`dup-${item}`} className="lp-marquee-pill" aria-hidden="true">{item}</span>
              ))}
            </div>
          </div>
        </section>

        {/* Band 4 — Ecosystem Section */}
        <section className="lp-section lp-section--alt">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-kicker">One Intelligent Ledger Ecosystem</p>
              <h2>
                <span className="lp-head-sans">Every Recurring Signal,</span>{' '}
                <span className="lp-head-serif">Working Together.</span>
              </h2>
              <p>
                Bring CSV import, descriptor review, forecasting, and cancellation tracking
                together in one workspace. Review your entire recurring ledger as one system.
              </p>
            </div>

            <EcosystemHubDiagram />

            <div className="lp-grid-3">
              <article className="lp-card">
                <span className="lp-card-icon" aria-hidden="true"><LayoutDashboard size={18} strokeWidth={1.75} /></span>
                <h3>Simplify Your Statement Review</h3>
                <p>One FinSight workspace replaces scattered spreadsheets and raw bank exports with a single evidence-backed view.</p>
              </article>
              <article className="lp-card">
                <span className="lp-card-icon" aria-hidden="true"><Search size={18} strokeWidth={1.75} /></span>
                <h3>Separate Metadata from Signals</h3>
                <p>Strip recognized autopay and gateway prefixes before comparing descriptors; merchant links always require explicit confirmation.</p>
              </article>
              <article className="lp-card">
                <span className="lp-card-icon" aria-hidden="true"><ShieldCheck size={18} strokeWidth={1.75} /></span>
                <h3>Operate with Clear Evidence</h3>
                <p>Trace every inferred pattern back to supporting observed debits, review gaps and price changes, and keep local previews in your tab.</p>
              </article>
            </div>
          </div>
        </section>

        {/* Band 5 — Our Modules / 8-Card Bento Grid */}
        <section id="features" className="lp-section lp-section--bordered">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-kicker">Our Modules</p>
              <h2>
                <span className="lp-head-sans">One Workspace.</span>{' '}
                <span className="lp-head-serif">End-to-End.</span>
              </h2>
              <p>Explore the views that turn raw transactions into clear recurring evidence.</p>
            </div>

            <div className="lp-features-grid">
              {MODULES.map(item => {
                const Icon = item.icon
                const disabled = demoMode && item.route === 'import'
                if (disabled) {
                  return (
                    <div key={item.route} className="lp-feature-card is-disabled" aria-disabled="true">
                      <ModuleMiniVisual route={item.route} />
                      <div className="lp-feature-top">
                        <span className="lp-card-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
                        <span className="mode-badge mode-badge--synthetic">Disabled in demo profile</span>
                      </div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>
                  )
                }
                return (
                  <button key={item.route} type="button" className="lp-feature-card" onClick={() => onNavigate(item.route)}>
                    <ModuleMiniVisual route={item.route} />
                    <span className="lp-card-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
                    <h3>{item.title}</h3>
                    <p>{item.description}</p>
                    <span className="lp-open-cue">Open Module <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" /></span>
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {/* Band 6 — Platform Capabilities Hub + Interactive Lab */}
        <section id="capabilities" className="lp-section lp-section--alt">
          <div className="lp-container lp-cap-split">
            <div className="lp-cap-intro">
              <p className="lp-kicker">Platform Capabilities</p>
              <h2>
                <span className="lp-head-sans">The Engine Behind</span>{' '}
                <span className="lp-head-serif">Every View.</span>
              </h2>
              <p>Conservative heuristics, explicit review gates, and browser-first privacy controls across the entire pipeline.</p>
              <button type="button" className="primary-button lp-cta-btn lp-cta-pill" onClick={() => onNavigate('overview')}>
                Get Started <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="lp-cap-grid">
              {CAPABILITIES.map(cap => (
                <article key={cap.title} className="lp-cap-card">
                  <h3>{cap.title}</h3>
                  <p>{cap.desc}</p>
                </article>
              ))}
            </div>
          </div>
          <div className="lp-container">
            <OrchestrationCascadeModel />
          </div>
        </section>

        <section id="interactive-lab" className="lp-section lp-section--bordered">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-kicker">Interactive Lab</p>
              <h2>Test how FinSight reasons before uploading a file</h2>
              <p>Explore descriptor stripping, cadence signals, short-month billing slots, and conditional cash-buffer math directly in your browser.</p>
            </div>
            <LandingInteractiveLab demoMode={demoMode} onNavigate={onNavigate} />
          </div>
        </section>

        {/* Band 7 — 4-Column Evidence & Trust Pillars + Privacy Modes */}
        <section id="trust" className="lp-section lp-section--alt">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-kicker">Built on Evidence</p>
              <h2>Design Rules Around Every Inference.</h2>
            </div>

            <div className="lp-grid-4">
              <article className="lp-card">
                <span className="badge-inferred">Epistemic Clarity</span>
                <h3>Detected Patterns Are Inferences</h3>
                <p>Derived from historical descriptors, amounts, and timing—never confused with observed debits.</p>
              </article>
              <article className="lp-card">
                <span className="badge-attention">Calendar Rigor</span>
                <h3>Future Charges Are Estimates</h3>
                <p>Projections adapt to short-month and adjacent-month billing slots with clear dashed visual cues.</p>
              </article>
              <article className="lp-card">
                <span className="badge-info">Privacy Boundaries</span>
                <h3>Choose Where Data Lives</h3>
                <p>Browser-tab CSV preview, loopback FastAPI, opt-in unencrypted SQLite, or encrypted PostgreSQL snapshots.</p>
              </article>
              <article className="lp-card">
                <span className="badge-revoked">Accountability</span>
                <h3>User-Reported Revocation</h3>
                <p>Marked as revoked (user-reported) records a user action—verify mandate status with your bank, issuer, or provider.</p>
              </article>
            </div>
          </div>
        </section>

        <section id="privacy-modes" className="lp-section lp-section--bordered">
          <div className="lp-container">
            <div className="lp-section-head">
              <p className="lp-kicker">Data Boundaries</p>
              <h2>Choose where your statement data goes</h2>
            </div>

            <PrivacyPipelineDiagram />

            <div className="lp-grid-3 lp-modes-cards">
              <article className="lp-card">
                <span className="mode-badge mode-badge--synthetic">Synthetic demo</span>
                <h3>Explore with zero uploads</h3>
                <p>Uses bundled sample data. The synthetic Docker profile disables private CSV import.</p>
              </article>
              <article className="lp-card">
                <span className="mode-badge mode-badge--local">Local app</span>
                <h3>Loopback analysis</h3>
                <p>Browser preview stays in the tab. Mapped rows go to loopback FastAPI. Named SQLite saves are opt-in, stored outside the repository, and unencrypted.</p>
              </article>
              <article className="lp-card">
                <span className="mode-badge mode-badge--hosted">Hosted pilot</span>
                <h3>Encrypted snapshots</h3>
                <p>Mapped rows go to the configured HTTPS host after sign-in. Explicit saves use encrypted PostgreSQL snapshots with retention, versioning, and period-aligned comparisons.</p>
              </article>
            </div>

            <div className="lp-caveat-note" role="note">
              <AlertCircle size={16} strokeWidth={1.75} aria-hidden="true" />
              <p>
                The synthetic challenge and blinded synthetic merchant holdout measure specific fixture
                outcomes. The real-data import exercise measured workflow behavior; it had no recurrence
                labels for an accuracy estimate.
              </p>
            </div>
          </div>
        </section>

        {/* Band 8 — Documentation & Guides */}
        <section id="insights" className="lp-section lp-section--alt">
          <div className="lp-container">
            <div className="lp-section-head-row">
              <div>
                <p className="lp-kicker">Documentation &amp; Guides</p>
                <h2>Read How FinSight Works.</h2>
              </div>
              <a
                href={`${REPO_URL}/blob/main/docs/handbook/README.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-button"
              >
                View Handbook <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>

            <div className="lp-grid-3">
              <a href={`${REPO_URL}/blob/main/docs/architecture.md`} target="_blank" rel="noopener noreferrer" className="lp-doc-card">
                <DocCoverArt variant="architecture" />
                <span className="mono-meta">Architecture</span>
                <h3>System Architecture &amp; Data Contract</h3>
                <p>How FastAPI, CSV analysis, PostgreSQL auth, and React views fit together.</p>
              </a>
              <a href={`${REPO_URL}/blob/main/docs/handbook/09-security-privacy.md`} target="_blank" rel="noopener noreferrer" className="lp-doc-card">
                <DocCoverArt variant="privacy" />
                <span className="mono-meta">Privacy &amp; Security</span>
                <h3>Storage, Credentials &amp; Recovery Boundaries</h3>
                <p>Browser-local previews, token handling, and hosted snapshot encryption.</p>
              </a>
              <a href={`${REPO_URL}/blob/main/docs/handbook/07-testing-and-debugging.md`} target="_blank" rel="noopener noreferrer" className="lp-doc-card">
                <DocCoverArt variant="verification" />
                <span className="mono-meta">Verification</span>
                <h3>Testing, Debugging &amp; Synthetic Holdouts</h3>
                <p>Unit tests, browser smoke harnesses, and evaluation limits.</p>
              </a>
            </div>

            <div className="lp-operator-strip">
              <div>
                <strong>Hosted Operations Guide</strong>
                <span>Deployment prerequisites, snapshot retention, and versioning details.</span>
              </div>
              <a
                href={`${REPO_URL}/blob/main/docs/handbook/08-hosted-operations.md`}
                target="_blank"
                rel="noopener noreferrer"
                className="secondary-button lp-cta-pill"
              >
                Read operator guide <ArrowUpRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* Band 9 — 3-Step Onboarding Strip */}
        <section id="how-it-works" className="lp-section lp-section--bordered">
          <div className="lp-container">
            <div className="lp-section-head-row">
              <div>
                <p className="lp-kicker">Getting Started</p>
                <h2>From Raw Statement to Clarity.</h2>
              </div>
              <button type="button" className="primary-button lp-cta-btn lp-cta-pill" onClick={() => onNavigate('overview')}>
                Try Synthetic Demo <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="lp-grid-3">
              <article className="lp-onboard-card">
                <span className="lp-onboard-num tabular-nums">01</span>
                <h3>Choose Your Mode</h3>
                <p>Start immediately on bundled synthetic data, run locally on loopback FastAPI, or sign in to a configured hosted pilot.</p>
              </article>
              <article className="lp-onboard-card">
                <span className="lp-onboard-num tabular-nums">02</span>
                <h3>Preview &amp; Map CSV</h3>
                <p>Drop a bank statement CSV locally, confirm column mapping, and inspect overlap before combining exports.</p>
              </article>
              <article className="lp-onboard-card">
                <span className="lp-onboard-num tabular-nums">03</span>
                <h3>Trace, Forecast &amp; Act</h3>
                <p>Inspect inferred patterns and supporting debits, explore cash-buffer estimates, export redacted-by-default .ics slots, and track provider cancellation steps.</p>
              </article>
            </div>
          </div>
        </section>

        {/* Band 10 — High-Impact Closing Statement Band */}
        <section className="lp-closing">
          <div className="lp-container lp-closing-card">
            <ClosingRibbonBackdrop />
            <div className="lp-closing-content">
              <h2>
                <span className="lp-head-sans">Experience</span>
                <span className="lp-head-serif">Clarity in Every Charge.</span>
              </h2>
              <p>Explore FinSight with bundled sample data—no upload or sign-in required.</p>
              <div className="lp-closing-actions">
                <button type="button" className="primary-button lp-cta-btn lp-cta-pill" onClick={() => onNavigate('overview')}>
                  Explore Synthetic Demo <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                </button>
                {user ? (
                  <button type="button" className="secondary-button lp-cta-btn lp-cta-pill" onClick={() => onNavigate('overview')}>
                    Open Workspace
                  </button>
                ) : (
                  <button type="button" className="secondary-button lp-cta-btn lp-cta-pill" onClick={() => openAuthModal('login')}>
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Band 11 — Multi-Column Editorial Footer */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-top">
            <div className="lp-footer-sig">
              <span className="lp-head-sans">Clarity in</span>
              <span className="lp-head-serif">Every Charge.</span>
            </div>

            <div className="lp-footer-cols">
              <div>
                <h4>Workspace</h4>
                <ul>
                  <li><button type="button" onClick={() => onNavigate('overview')}>Overview</button></li>
                  <li><button type="button" onClick={() => onNavigate('recurring')}>Recurring payments</button></li>
                  <li><button type="button" onClick={() => onNavigate('transactions')}>Transactions</button></li>
                  <li><button type="button" onClick={() => onNavigate('forecast')}>Forecast</button></li>
                  <li><button type="button" onClick={() => onNavigate('review')}>Review</button></li>
                  <li><button type="button" onClick={() => onNavigate('ask')}>Ask FinSight</button></li>
                </ul>
              </div>
              <div>
                <h4>Data &amp; Tools</h4>
                <ul>
                  {!demoMode && (
                    <li><button type="button" onClick={() => onNavigate('import')}>Import statement</button></li>
                  )}
                  <li><button type="button" onClick={() => onNavigate('evaluation')}>Evaluation &amp; audit</button></li>
                  <li><a href="#privacy-modes">Synthetic demo</a></li>
                  <li><a href="#privacy-modes">Local app</a></li>
                  <li><a href="#privacy-modes">Hosted pilot</a></li>
                </ul>
              </div>
              <div>
                <h4>Documentation</h4>
                <ul>
                  <li><a href={`${REPO_URL}/blob/main/docs/handbook/README.md`} target="_blank" rel="noopener noreferrer">Complete Handbook</a></li>
                  <li><a href={`${REPO_URL}/blob/main/docs/architecture.md`} target="_blank" rel="noopener noreferrer">Architecture</a></li>
                  <li><a href={`${REPO_URL}/blob/main/docs/data_contract.md`} target="_blank" rel="noopener noreferrer">Data Contract</a></li>
                  <li><a href={`${REPO_URL}/blob/main/docs/handbook/07-testing-and-debugging.md`} target="_blank" rel="noopener noreferrer">Testing &amp; Debugging</a></li>
                </ul>
              </div>
              <div>
                <h4>Trust &amp; Privacy</h4>
                <ul>
                  <li><a href={`${REPO_URL}/blob/main/docs/handbook/09-security-privacy.md`} target="_blank" rel="noopener noreferrer">Privacy &amp; Security</a></li>
                  <li><a href={`${REPO_URL}/blob/main/docs/handbook/08-hosted-operations.md`} target="_blank" rel="noopener noreferrer">Hosted Operations</a></li>
                  <li><a href={`${REPO_URL}/blob/main/docs/engineering/implementation-log.md`} target="_blank" rel="noopener noreferrer">Implementation Log</a></li>
                  <li><a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub Repository</a></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <p className="lp-footer-copy">© 2026 FinSight · Contributors: SwastikShaw26 (Swastik Shaw) &amp; Fermisloth (Suyash Singh)</p>
            <p className="lp-footer-fine">
              A detected pattern is an inference. A future charge is an estimate. Marked as revoked
              (user-reported) records a user action. Always verify mandate status with your bank,
              issuer, or provider. FinSight is analytical software—not a bank, licensed payment
              processor, or financial advisor.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
