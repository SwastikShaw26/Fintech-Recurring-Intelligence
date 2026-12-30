import { useEffect, useRef, useState } from 'react'
import './LandingHeroStage.css'

type ScreenFilter = 'all' | 'recurring' | 'inferred'
type DockView = 'ledger' | 'review' | 'forecast'
type OrbId = 'upi' | 'nach' | 'card' | 'csv'
type LinkChoice = 'unconfirmed' | 'confirmed' | 'separate'

const SCREEN_VIEWS: Readonly<Record<ScreenFilter, {
  label: string
  total: string
  note: string
  dashLength: number
  observed: string
  estimated: string
}>> = {
  all: {
    label: 'Monthly estimate',
    total: '₹2,648',
    note: '4 sample items',
    dashLength: 74,
    observed: '₹2,169',
    estimated: '₹479',
  },
  recurring: {
    label: 'Observed cadence',
    total: '₹2,169',
    note: '3 regular debits',
    dashLength: 88,
    observed: '₹2,169',
    estimated: '₹0',
  },
  inferred: {
    label: 'Inferred pattern',
    total: '₹479',
    note: '1 under review',
    dashLength: 32,
    observed: '₹0',
    estimated: '₹479',
  },
} as const

const RAIL_ORBS: readonly {
  readonly id: OrbId
  readonly label: string
  readonly sub: string
  readonly caption: string
  readonly className: string
  readonly ariaLabel: string
  readonly nodX: number
  readonly nodY: number
  readonly nodZ: number
}[] = [
  {
    id: 'upi',
    label: 'UPI',
    sub: 'AutoPay',
    ariaLabel: 'Inspect UPI input support',
    caption: 'UPI · Separates AutoPay gateway codes from core merchant names — links always require confirmation.',
    className: 'lhs-orb lhs-orb--upi',
    nodX: 4,
    nodY: -7,
    nodZ: -1.2,
  },
  {
    id: 'nach',
    label: 'NACH',
    sub: 'Mandates',
    ariaLabel: 'Inspect NACH input support',
    caption: 'NACH · Traces recurring bank-clearing debits across monthly and short-month billing slots.',
    className: 'lhs-orb lhs-orb--nach',
    nodX: -3,
    nodY: -6,
    nodZ: 1.1,
  },
  {
    id: 'card',
    label: 'Card',
    sub: 'Descriptors',
    ariaLabel: 'Inspect Card input support',
    caption: 'Card · Surfaces sustained price shifts, possible duplicates, and charges resuming after a gap.',
    className: 'lhs-orb lhs-orb--card',
    nodX: 4,
    nodY: 7,
    nodZ: 1.2,
  },
  {
    id: 'csv',
    label: 'CSV',
    sub: 'Local tab',
    ariaLabel: 'Inspect CSV input support',
    caption: 'CSV · Preview stays inside your browser tab; map columns and inspect overlap before analysis.',
    className: 'lhs-orb lhs-orb--csv',
    nodX: -3,
    nodY: 6,
    nodZ: -1.1,
  },
] as const

const DEFAULT_CAPTION = 'Illustrative preview · Synthetic data · Click an orb or dock tab to inspect.'

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function LandingHeroStage() {
  const stageRef = useRef<HTMLDivElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const targetRef = useRef({ px: 0, py: 0, sp: 0 })
  const currentRef = useRef({ px: 0, py: 0, sp: 0, ix: 0, iy: 0, iz: 0, iscale: 0 })
  const impulseRef = useRef({ x: 0, y: 0, z: 0, scale: 0 })
  const startLoopRef = useRef<(() => void) | null>(null)

  const [filter, setFilter] = useState<ScreenFilter>('all')
  const [dockView, setDockView] = useState<DockView>('ledger')
  const [activeOrb, setActiveOrb] = useState<OrbId | null>(null)
  const [linkChoice, setLinkChoice] = useState<LinkChoice>('unconfirmed')

  const view = SCREEN_VIEWS[filter]
  const currentOrb = RAIL_ORBS.find(orb => orb.id === activeOrb) ?? null

  useEffect(() => {
    const stage = stageRef.current
    if (!stage || typeof window === 'undefined') return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const finePointer = window.matchMedia('(pointer: fine)').matches
    if (reducedMotion) return

    function computeScrollProgress() {
      if (!stage) return 0
      const rect = stage.getBoundingClientRect()
      const viewportH = window.innerHeight || 900
      const raw = (viewportH - rect.top) / (viewportH + rect.height)
      return Math.max(0, Math.min(1, raw))
    }

    function tick() {
      rafRef.current = null
      if (!stage) return

      const tgt = targetRef.current
      const cur = currentRef.current
      const imp = impulseRef.current

      cur.sp = lerp(cur.sp, tgt.sp, 0.1)
      cur.px = lerp(cur.px, tgt.px, 0.12)
      cur.py = lerp(cur.py, tgt.py, 0.12)
      cur.ix = lerp(cur.ix, imp.x, 0.16)
      cur.iy = lerp(cur.iy, imp.y, 0.16)
      cur.iz = lerp(cur.iz, imp.z, 0.16)
      cur.iscale = lerp(cur.iscale, imp.scale, 0.18)

      imp.x *= 0.86
      imp.y *= 0.86
      imp.z *= 0.86
      imp.scale *= 0.82
      if (Math.abs(imp.x) < 0.02) imp.x = 0
      if (Math.abs(imp.y) < 0.02) imp.y = 0
      if (Math.abs(imp.z) < 0.02) imp.z = 0
      if (Math.abs(imp.scale) < 0.001) imp.scale = 0

      const scrollTilt = (cur.sp - 0.35) * 14
      const rx = 5 - cur.py * 5.5 + (cur.sp - 0.35) * -6 + cur.ix
      const ry = -6 + cur.px * 8.5 + scrollTilt + cur.iy
      const rz = -0.8 + cur.px * 0.8 + cur.iz
      const ty = (cur.sp - 0.35) * -22
      const scale = 1 + cur.iscale
      const waveShift = (cur.sp - 0.5) * -44 + cur.px * -12
      const sheenX = cur.px * 26 + (cur.sp - 0.4) * 38

      stage.style.setProperty('--rx', `${rx.toFixed(2)}deg`)
      stage.style.setProperty('--ry', `${ry.toFixed(2)}deg`)
      stage.style.setProperty('--rz', `${rz.toFixed(2)}deg`)
      stage.style.setProperty('--ty', `${ty.toFixed(1)}px`)
      stage.style.setProperty('--scale', scale.toFixed(3))
      stage.style.setProperty('--px', cur.px.toFixed(3))
      stage.style.setProperty('--py', cur.py.toFixed(3))
      stage.style.setProperty('--wave-shift', `${waveShift.toFixed(1)}px`)
      stage.style.setProperty('--sheen-x', `${sheenX.toFixed(1)}px`)

      const settled =
        Math.abs(cur.sp - tgt.sp) < 0.001 &&
        Math.abs(cur.px - tgt.px) < 0.002 &&
        Math.abs(cur.py - tgt.py) < 0.002 &&
        Math.abs(cur.ix) < 0.04 &&
        Math.abs(cur.iy) < 0.04 &&
        Math.abs(cur.iz) < 0.04 &&
        Math.abs(cur.iscale) < 0.002 &&
        imp.x === 0 && imp.y === 0 && imp.z === 0 && imp.scale === 0

      if (!settled) {
        rafRef.current = window.requestAnimationFrame(tick)
      }
    }

    function startLoop() {
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(tick)
      }
    }

    startLoopRef.current = startLoop

    function handleScroll() {
      targetRef.current.sp = computeScrollProgress()
      startLoop()
    }

    function handlePointerMove(event: PointerEvent) {
      if (!stage) return
      const rect = stage.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return
      targetRef.current.px = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1))
      targetRef.current.py = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1))
      startLoop()
    }

    function handlePointerLeave() {
      targetRef.current.px = 0
      targetRef.current.py = 0
      startLoop()
    }

    targetRef.current.sp = computeScrollProgress()
    startLoop()

    window.addEventListener('scroll', handleScroll, { passive: true })
    window.addEventListener('resize', handleScroll, { passive: true })
    if (finePointer) {
      stage.addEventListener('pointermove', handlePointerMove)
      stage.addEventListener('pointerleave', handlePointerLeave)
    }

    return () => {
      startLoopRef.current = null
      window.removeEventListener('scroll', handleScroll)
      window.removeEventListener('resize', handleScroll)
      if (finePointer) {
        stage.removeEventListener('pointermove', handlePointerMove)
        stage.removeEventListener('pointerleave', handlePointerLeave)
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [])

  function triggerImpulse(x: number, y: number, z: number, scale = -0.018) {
    impulseRef.current = { x, y, z, scale }
    startLoopRef.current?.()
  }

  function handleOrbClick(orb: (typeof RAIL_ORBS)[number]) {
    setActiveOrb(current => (current === orb.id ? null : orb.id))
    triggerImpulse(orb.nodX, orb.nodY, orb.nodZ, 0.014)
  }

  function handleDockSelect(next: DockView) {
    setDockView(next)
    triggerImpulse(2.5, next === 'ledger' ? -3 : next === 'forecast' ? 3 : 0, 0, -0.02)
  }

  return (
    <div ref={stageRef} className="lhs-stage" aria-label="Interactive FinSight flagship showcase">
      {/* Layer 1: Sculpted Multi-Layer Iridescent Liquid-Glass Wave */}
      <div className="lhs-wave-wrap" aria-hidden="true">
        <svg className="lhs-wave-svg" viewBox="0 0 1440 520" fill="none" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="lhs-wave-prism-a" x1="0" y1="280" x2="1440" y2="160" gradientUnits="userSpaceOnUse">
              <stop offset="0%" className="lhs-stop-teal" stopOpacity="0.34" />
              <stop offset="32%" className="lhs-stop-cobalt" stopOpacity="0.32" />
              <stop offset="68%" className="lhs-stop-violet" stopOpacity="0.3" />
              <stop offset="100%" className="lhs-stop-coral" stopOpacity="0.24" />
            </linearGradient>
            <linearGradient id="lhs-wave-prism-b" x1="120" y1="80" x2="1320" y2="440" gradientUnits="userSpaceOnUse">
              <stop offset="0%" className="lhs-stop-pearl" stopOpacity="0.9" />
              <stop offset="38%" className="lhs-stop-cobalt" stopOpacity="0.24" />
              <stop offset="72%" className="lhs-stop-teal" stopOpacity="0.28" />
              <stop offset="100%" className="lhs-stop-amber" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="lhs-wave-crest" x1="0" y1="200" x2="1440" y2="260" gradientUnits="userSpaceOnUse">
              <stop offset="0%" className="lhs-stop-paper" stopOpacity="0.15" />
              <stop offset="50%" className="lhs-stop-paper" stopOpacity="0.92" />
              <stop offset="100%" className="lhs-stop-paper" stopOpacity="0.15" />
            </linearGradient>
          </defs>

          <path
            className="lhs-wave-band lhs-wave-band--1"
            d="M-80 350 C200 120, 480 440, 740 245 C980 70, 1210 340, 1520 180 L1520 420 C1220 500, 960 250, 720 410 C450 560, 210 260, -80 460 Z"
            fill="url(#lhs-wave-prism-a)"
          />
          <path
            className="lhs-wave-band lhs-wave-band--2"
            d="M-80 280 C260 440, 520 110, 810 265 C1060 400, 1250 135, 1520 255 L1520 355 C1240 235, 1040 495, 790 365 C510 215, 240 520, -80 365 Z"
            fill="url(#lhs-wave-prism-b)"
          />
          <path
            className="lhs-wave-crest-line"
            d="M-40 315 C240 165, 500 390, 760 235 C1010 95, 1230 300, 1480 195"
            stroke="url(#lhs-wave-crest)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Layer 2: Soft Radial Ground Shadow */}
      <div className="lhs-ground-shadow" aria-hidden="true" />

      {/* Layer 3: Flagship Anodized Rising Phone */}
      <div className="lhs-phone-perspective">
        <div className="lhs-phone-bob">
          <div className="lhs-phone-rig">
            <span className="lhs-side-btn lhs-side-btn--action" aria-hidden="true" />
            <span className="lhs-side-btn lhs-side-btn--vol-up" aria-hidden="true" />
            <span className="lhs-side-btn lhs-side-btn--vol-down" aria-hidden="true" />
            <span className="lhs-side-btn lhs-side-btn--power" aria-hidden="true" />

            <div className="lhs-phone-bezel">
              <div className="lhs-phone-sheen" aria-hidden="true" />
              <div className="lhs-phone-island" aria-hidden="true">
                <span className="lhs-island-lens" />
              </div>

              <div className="lhs-phone-screen">
                <div className="lhs-status-bar" aria-hidden="true">
                  <span className="tabular-nums">9:41</span>
                  <span className="lhs-status-bars" />
                </div>

                <div className="lhs-app-head">
                  <div className="lhs-app-brand">
                    <svg width="18" height="18" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <rect width="28" height="28" rx="7" className="lp-brand-mark-bg" />
                      <path d="M9 7H20V10H12.5V13H18.5V16H12.5V21H9V7Z" className="lp-brand-mark-fg" />
                    </svg>
                    <strong>FinSight</strong>
                  </div>
                  <span className={activeOrb ? 'mode-badge mode-badge--local lhs-mini-badge' : 'mode-badge mode-badge--synthetic lhs-mini-badge'}>
                    {activeOrb ? currentOrb?.label : 'Synthetic'}
                  </span>
                </div>

                <div className="lhs-screen-body">
                  {dockView === 'ledger' && (
                    <div key="ledger" className="lhs-screen-panel-in">
                      <div className="lhs-screen-tabs" role="group" aria-label="Preview screen filter">
                        {(['all', 'recurring', 'inferred'] as const).map(tab => (
                          <button
                            key={tab}
                            type="button"
                            className="lhs-screen-tab"
                            aria-pressed={filter === tab}
                            onClick={() => {
                              setFilter(tab)
                              triggerImpulse(2, tab === 'all' ? 0 : tab === 'recurring' ? -3 : 3, 0, -0.016)
                            }}
                          >
                            {tab === 'all' ? 'All' : tab === 'recurring' ? 'Recurring' : 'Inferred'}
                          </button>
                        ))}
                      </div>

                      <div className="lhs-screen-hero" aria-live="polite">
                        <svg className="lhs-mini-ring" viewBox="0 0 64 64" aria-hidden="true">
                          <circle cx="32" cy="32" r="24" className="lhs-ring-track" />
                          <circle
                            cx="32"
                            cy="32"
                            r="24"
                            pathLength="100"
                            className={filter === 'inferred' ? 'lhs-ring-fill is-inferred' : 'lhs-ring-fill'}
                            strokeDasharray={`${view.dashLength} 100`}
                            strokeDashoffset="0"
                            transform="rotate(-90 32 32)"
                          />
                        </svg>
                        <div className="lhs-hero-nums">
                          <span className="lhs-screen-label">{view.label}</span>
                          <strong className="lhs-screen-total tabular-nums">{view.total}</strong>
                          <span className="lhs-screen-note">{view.note}</span>
                        </div>
                      </div>

                      <div className="lhs-mini-kpis">
                        <div className="lhs-mini-kpi">
                          <span>Observed</span>
                          <strong className="tabular-nums">{view.observed}</strong>
                        </div>
                        <div className="lhs-mini-kpi is-inferred">
                          <span>Est. next 30d</span>
                          <strong className="tabular-nums">{view.estimated}</strong>
                        </div>
                      </div>

                      <ul className="lhs-mini-rows" aria-label="Sample statement rows">
                        <li className={activeOrb === 'upi' ? 'lhs-mini-row is-highlight' : 'lhs-mini-row'}>
                          <span className="lhs-row-dot is-brand" aria-hidden="true" />
                          <div className="lhs-row-copy">
                            <strong>StreamFlow Media</strong>
                            <span>UPI AutoPay · Observed</span>
                          </div>
                          <strong className="tabular-nums">₹649</strong>
                        </li>
                        <li className={activeOrb === 'card' ? 'lhs-mini-row is-highlight' : 'lhs-mini-row'}>
                          <span className="lhs-row-dot is-inferred" aria-hidden="true" />
                          <div className="lhs-row-copy">
                            <strong>FITPULSE CLUB</strong>
                            <span className="lhs-row-tag">Unconfirmed link</span>
                          </div>
                          <strong className="tabular-nums">₹479</strong>
                        </li>
                        <li className={activeOrb === 'nach' || activeOrb === 'csv' ? 'lhs-mini-row is-highlight' : 'lhs-mini-row'}>
                          <span className="lhs-row-dot is-attention" aria-hidden="true" />
                          <div className="lhs-row-copy">
                            <strong>CloudVault</strong>
                            <span>NACH · Est. Day 28</span>
                          </div>
                          <strong className="tabular-nums">₹499</strong>
                        </li>
                      </ul>
                    </div>
                  )}

                  {dockView === 'review' && (
                    <div key="review" className="lhs-screen-panel-in lhs-mini-review">
                      <div className="lhs-mini-review-head">
                        <span>Descriptor review</span>
                        <span className={
                          linkChoice === 'confirmed'
                            ? 'badge-confirmed lhs-mini-badge'
                            : linkChoice === 'separate'
                              ? 'mode-badge mode-badge--synthetic lhs-mini-badge'
                              : 'badge-inferred lhs-mini-badge'
                        }>
                          {linkChoice === 'confirmed' ? 'User-confirmed' : linkChoice === 'separate' ? 'Kept separate' : 'Unconfirmed link'}
                        </span>
                      </div>

                      <div className="lhs-mini-token-box">
                        <span className="mono-meta">UPI</span>
                        <span className="mono-meta">AUTOPAY</span>
                        <span className="mono-meta">REF 4192</span>
                        <strong>FITPULSE CLUB MUM</strong>
                      </div>

                      <p className="lhs-mini-note">
                        Metadata separated from core descriptor. Links never merge automatically.
                      </p>

                      <div className="lhs-mini-actions">
                        <button
                          type="button"
                          className="primary-button lhs-mini-btn"
                          onClick={() => {
                            setLinkChoice('confirmed')
                            triggerImpulse(3, -3.5, -1, 0.016)
                          }}
                        >
                          Confirm link
                        </button>
                        <button
                          type="button"
                          className="secondary-button lhs-mini-btn"
                          onClick={() => {
                            setLinkChoice('separate')
                            triggerImpulse(-2.5, 3.5, 1, -0.014)
                          }}
                        >
                          Keep separate
                        </button>
                      </div>
                    </div>
                  )}

                  {dockView === 'forecast' && (
                    <div key="forecast" className="lhs-screen-panel-in lhs-mini-forecast">
                      <div className="lhs-mini-review-head">
                        <span>30-day cadence</span>
                        <span className="badge-attention lhs-mini-badge">Short-month fit</span>
                      </div>
                      <svg className="lhs-mini-spark-svg" viewBox="0 0 220 76" role="img" aria-label="Observed debit to dashed Day 28 estimated billing slot">
                        <line x1="12" y1="60" x2="208" y2="60" className="lhs-spark-axis" />
                        <polyline points="24,42 84,42 140,42" className="lhs-spark-solid" />
                        <line x1="140" y1="42" x2="196" y2="30" className="lhs-spark-dashed" strokeDasharray="4 3" />
                        <circle cx="24" cy="42" r="4" className="lhs-spark-dot" />
                        <circle cx="84" cy="42" r="4" className="lhs-spark-dot" />
                        <circle cx="140" cy="42" r="4" className="lhs-spark-dot" />
                        <circle cx="196" cy="30" r="5" className="lhs-spark-dot-est" strokeDasharray="2 2" />
                        <text x="24" y="72" textAnchor="middle" className="lhs-spark-text">Nov</text>
                        <text x="84" y="72" textAnchor="middle" className="lhs-spark-text">Dec</text>
                        <text x="140" y="72" textAnchor="middle" className="lhs-spark-text">Jan</text>
                        <text x="196" y="72" textAnchor="middle" className="lhs-spark-text">Feb 28</text>
                      </svg>
                      <div className="lhs-mini-kpi is-inferred">
                        <span>Anchor 31 → Clamped slot</span>
                        <strong className="tabular-nums">Day 28 · Est. only</strong>
                      </div>
                      <p className="lhs-mini-note">
                        Assumes the observed cadence continues. Verify dates with your provider.
                      </p>
                    </div>
                  )}
                </div>

                <div className="lhs-dock" role="tablist" aria-label="Phone preview views">
                  {([
                    ['ledger', 'Ledger'],
                    ['review', 'Review'],
                    ['forecast', 'Forecast'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={dockView === id}
                      className="lhs-dock-btn"
                      onClick={() => handleDockSelect(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Layer 4: 4 Sculpted Liquid-Glass Droplet Orbs */}
      <div className="lhs-orbs-layer" role="group" aria-label="Supported payment rails and input formats">
        {RAIL_ORBS.map(orb => (
          <button
            key={orb.id}
            type="button"
            className={orb.className}
            aria-label={orb.ariaLabel}
            aria-pressed={activeOrb === orb.id}
            onClick={() => handleOrbClick(orb)}
          >
            <span className="lhs-orb-spec" aria-hidden="true" />
            <span className="lhs-orb-core">
              <strong className="lhs-orb-label">{orb.label}</strong>
              <span className="lhs-orb-sub">{orb.sub}</span>
            </span>
          </button>
        ))}
      </div>

      {/* Clean Micro-Caption */}
      <div className="lhs-bottom-meta">
        <p className="lhs-caption" aria-live="polite">
          {currentOrb ? currentOrb.caption : DEFAULT_CAPTION}
        </p>
      </div>
    </div>
  )
}
