import { useState } from 'react'
import type { AppRouteId } from '../routing.ts'
import './LandingVisualModels.css'

type CascadeScenarioId = 'upi' | 'card' | 'nach'

interface CascadeScenario {
  readonly id: CascadeScenarioId
  readonly tab: string
  readonly raw: string
  readonly stripped: string
  readonly rule: string
  readonly outcomeLabel: string
  readonly outcomeTone: 'confirmed' | 'inferred' | 'attention'
  readonly note: string
}

const CASCADE_SCENARIOS: readonly CascadeScenario[] = [
  {
    id: 'upi',
    tab: 'UPI AutoPay',
    raw: 'UPI/AUTOPAY/4192/STREAMFLOW',
    stripped: 'StreamFlow',
    rule: 'Monthly anchor · ±3d posting window',
    outcomeLabel: 'Observed · 4 debits',
    outcomeTone: 'confirmed',
    note: 'Recognized autopay metadata separated from the merchant label.',
  },
  {
    id: 'card',
    tab: 'Card Price Shift',
    raw: 'POS 8831 FITPULSE CLUB MUM',
    stripped: 'FITPULSE CLUB',
    rule: 'Sustained shift · ₹429 → ₹479',
    outcomeLabel: 'Review · Unconfirmed link',
    outcomeTone: 'inferred',
    note: 'Flagged for review; links never merge without explicit confirmation.',
  },
  {
    id: 'nach',
    tab: 'NACH Short-Month',
    raw: 'NACH/DR/00219/CLOUDVAULT',
    stripped: 'CloudVault',
    rule: 'Anchor 31 → Clamped Day 28',
    outcomeLabel: 'Est. · Short-month slot',
    outcomeTone: 'attention',
    note: 'Future billing dates are estimates—verify with your provider.',
  },
] as const

const HUB_INPUTS = [
  { id: 'upi', label: 'UPI AutoPay', y: 42 },
  { id: 'nach', label: 'NACH', y: 98 },
  { id: 'card', label: 'Card', y: 154 },
  { id: 'csv', label: 'Bank CSV', y: 210 },
  { id: 'manual', label: 'Manual Map', y: 266 },
] as const

const HUB_OUTPUTS = [
  { id: 'ledger', label: 'Ledger', y: 66 },
  { id: 'forecast', label: 'Forecast', y: 124 },
  { id: 'review', label: 'Review', y: 182 },
  { id: 'export', label: 'CSV / .ics', y: 240 },
] as const

type HubNodeId = (typeof HUB_INPUTS)[number]['id'] | (typeof HUB_OUTPUTS)[number]['id'] | null

const HUB_NOTES: Readonly<Record<Exclude<HubNodeId, null>, string>> = {
  upi: 'Separates UPI AutoPay gateway prefixes from core merchant descriptors.',
  nach: 'Tracks monthly bank-clearing NACH debits including short-month clamping.',
  card: 'Detects sustained price shifts, possible duplicates, and resumed charges.',
  csv: 'Previews statement CSV headers and rows locally inside your browser tab.',
  manual: 'Explicit column mapping lets you inspect overlap before combining exports.',
  ledger: 'Evidence-backed recurring view linking every pattern to observed debits.',
  forecast: '30-day estimated obligations with dashed visual cues and cash buffers.',
  review: 'Queue of possible duplicates, gaps, and unconfirmed merchant link signals.',
  export: 'Download cost summary CSV, activity JSON, or redacted-by-default .ics.',
}

export function OrchestrationCascadeModel() {
  const [activeId, setActiveId] = useState<CascadeScenarioId>('upi')
  const scenario = CASCADE_SCENARIOS.find(item => item.id === activeId) ?? CASCADE_SCENARIOS[0]

  const badgeClass =
    scenario.outcomeTone === 'confirmed'
      ? 'badge-confirmed'
      : scenario.outcomeTone === 'inferred'
        ? 'badge-inferred'
        : 'badge-attention'

  return (
    <div className="lvm-cascade" role="region" aria-label="Illustrative statement routing cascade">
      <div className="lvm-cascade-head">
        <div className="lvm-cascade-tabs" role="tablist" aria-label="Cascade scenario">
          {CASCADE_SCENARIOS.map(item => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={activeId === item.id}
              className="lvm-cascade-tab"
              onClick={() => setActiveId(item.id)}
            >
              {item.tab}
            </button>
          ))}
        </div>
        <span className="lvm-quiet-tag">Illustrative · Synthetic</span>
      </div>

      <div className="lvm-cascade-flow" aria-live="polite">
        <div className="lvm-stage-box">
          <span className="lvm-stage-kicker">01 Raw Line</span>
          <code className="lvm-stage-code">{scenario.raw}</code>
        </div>

        <svg className="lvm-connector" viewBox="0 0 36 20" fill="none" aria-hidden="true">
          <path d="M2 10H30" className="lvm-conn-line" />
          <path d="M24 5L31 10L24 15" className="lvm-conn-arrow" />
        </svg>

        <div className="lvm-stage-box">
          <span className="lvm-stage-kicker">02 Signal</span>
          <strong className="lvm-stage-strong">{scenario.stripped}</strong>
        </div>

        <svg className="lvm-connector" viewBox="0 0 36 20" fill="none" aria-hidden="true">
          <path d="M2 10H30" className="lvm-conn-line" strokeDasharray="4 3" />
          <path d="M24 5L31 10L24 15" className="lvm-conn-arrow is-inferred" />
        </svg>

        <div className="lvm-stage-box lvm-stage-box--rule">
          <span className="lvm-stage-kicker">03 Heuristic</span>
          <span className="lvm-stage-text">{scenario.rule}</span>
        </div>

        <svg className="lvm-connector" viewBox="0 0 36 20" fill="none" aria-hidden="true">
          <path d="M2 10H30" className="lvm-conn-line is-brand" />
          <path d="M24 5L31 10L24 15" className="lvm-conn-arrow is-brand" />
        </svg>

        <div className="lvm-stage-box lvm-stage-box--outcome">
          <span className="lvm-stage-kicker">04 Output</span>
          <span className={badgeClass}>{scenario.outcomeLabel}</span>
        </div>
      </div>

      <p className="lvm-cascade-note">{scenario.note}</p>
    </div>
  )
}

export function EcosystemHubDiagram() {
  const [selected, setSelected] = useState<HubNodeId>(null)

  function toggleNode(id: Exclude<HubNodeId, null>) {
    setSelected(current => (current === id ? null : id))
  }

  return (
    <div className="lvm-hub-card" role="region" aria-label="FinSight ecosystem connection diagram">
      <svg className="lvm-hub-svg" viewBox="0 0 880 308" fill="none" role="img" aria-label="Inputs connecting through FinSight core into ledger outputs">
        <defs>
          <linearGradient id="lvm-hub-core-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" className="lvm-stop-teal" stopOpacity="0.22" />
            <stop offset="50%" className="lvm-stop-pearl" stopOpacity="0.95" />
            <stop offset="100%" className="lvm-stop-violet" stopOpacity="0.22" />
          </linearGradient>
          <linearGradient id="lvm-hub-line-grad" x1="160" y1="0" x2="720" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="lvm-stop-cobalt" stopOpacity="0.45" />
            <stop offset="50%" className="lvm-stop-teal" stopOpacity="0.85" />
            <stop offset="100%" className="lvm-stop-violet" stopOpacity="0.5" />
          </linearGradient>
        </defs>

        {/* Subtle ambient prism halo behind core */}
        <circle cx="440" cy="154" r="96" className="lvm-hub-halo" />
        <circle cx="440" cy="154" r="70" className="lvm-hub-ring" strokeDasharray="5 5" />

        {/* Input -> Core curves */}
        {HUB_INPUTS.map(node => {
          const active = selected === node.id
          return (
            <path
              key={`in-${node.id}`}
              d={`M186 ${node.y} C292 ${node.y}, 306 154, 376 154`}
              className={active ? 'lvm-hub-path is-active' : 'lvm-hub-path'}
            />
          )
        })}

        {/* Core -> Output curves */}
        {HUB_OUTPUTS.map(node => {
          const active = selected === node.id
          return (
            <path
              key={`out-${node.id}`}
              d={`M504 154 C574 154, 588 ${node.y}, 694 ${node.y}`}
              className={active ? 'lvm-hub-path is-active' : 'lvm-hub-path'}
              strokeDasharray={node.id === 'forecast' ? '6 4' : undefined}
            />
          )
        })}

        {/* Left Input Nodes */}
        {HUB_INPUTS.map(node => {
          const active = selected === node.id
          return (
            <g
              key={node.id}
              className={active ? 'lvm-hub-node is-active' : 'lvm-hub-node'}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`Inspect ${node.label}`}
              onClick={() => toggleNode(node.id)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleNode(node.id)
                }
              }}
            >
              <rect x="34" y={node.y - 19} width="152" height="38" rx="19" className="lvm-hub-pill" />
              <circle cx="56" cy={node.y} r="4.5" className="lvm-hub-dot is-in" />
              <text x="72" y={node.y + 4.5} className="lvm-hub-label">{node.label}</text>
            </g>
          )
        })}

        {/* Center Prism Core */}
        <g>
          <rect x="376" y="106" width="128" height="96" rx="28" fill="url(#lvm-hub-core-grad)" className="lvm-hub-core" />
          <text x="440" y="150" textAnchor="middle" className="lvm-hub-core-title">FinSight.</text>
          <text x="440" y="170" textAnchor="middle" className="lvm-hub-core-sub">Evidence Engine</text>
        </g>

        {/* Right Output Nodes */}
        {HUB_OUTPUTS.map(node => {
          const active = selected === node.id
          return (
            <g
              key={node.id}
              className={active ? 'lvm-hub-node is-active' : 'lvm-hub-node'}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`Inspect ${node.label}`}
              onClick={() => toggleNode(node.id)}
              onKeyDown={event => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleNode(node.id)
                }
              }}
            >
              <rect x="694" y={node.y - 19} width="152" height="38" rx="19" className="lvm-hub-pill" />
              <circle cx="716" cy={node.y} r="4.5" className={node.id === 'forecast' ? 'lvm-hub-dot is-inferred' : 'lvm-hub-dot is-out'} />
              <text x="732" y={node.y + 4.5} className="lvm-hub-label">{node.label}</text>
            </g>
          )
        })}
      </svg>

      <p className="lvm-hub-caption" aria-live="polite">
        {selected
          ? HUB_NOTES[selected]
          : 'Click any input or output node to see how FinSight connects statement rows to traceable evidence.'}
      </p>
    </div>
  )
}

export function ModuleMiniVisual({ route }: { route: AppRouteId }) {
  return (
    <div className="lvm-thumb" aria-hidden="true">
      {route === 'overview' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <circle cx="38" cy="34" r="20" className="lvm-t-track" />
          <circle cx="38" cy="34" r="20" pathLength="100" strokeDasharray="62 100" transform="rotate(-90 38 34)" className="lvm-t-teal" />
          <circle cx="38" cy="34" r="20" pathLength="100" strokeDasharray="20 100" strokeDashoffset="-66" transform="rotate(-90 38 34)" className="lvm-t-violet" />
          <rect x="74" y="16" width="84" height="10" rx="4" className="lvm-t-bar-strong" />
          <rect x="74" y="32" width="60" height="8" rx="4" className="lvm-t-bar-soft" />
          <rect x="74" y="46" width="92" height="8" rx="4" className="lvm-t-bar-tint" />
        </svg>
      )}

      {route === 'recurring' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="14" y="11" width="152" height="14" rx="5" className="lvm-t-row" />
          <circle cx="26" cy="18" r="3.5" className="lvm-t-dot-teal" />
          <rect x="36" y="15.5" width="64" height="5" rx="2.5" className="lvm-t-bar-strong" />
          <rect x="128" y="15.5" width="28" height="5" rx="2.5" className="lvm-t-bar-teal" />

          <rect x="14" y="29" width="152" height="14" rx="5" className="lvm-t-row" />
          <circle cx="26" cy="36" r="3.5" className="lvm-t-dot-violet" />
          <rect x="36" y="33.5" width="52" height="5" rx="2.5" className="lvm-t-bar-strong" />
          <rect x="128" y="33.5" width="28" height="5" rx="2.5" className="lvm-t-bar-violet" />

          <rect x="14" y="47" width="152" height="14" rx="5" className="lvm-t-row" />
          <circle cx="26" cy="54" r="3.5" className="lvm-t-dot-amber" />
          <rect x="36" y="51.5" width="70" height="5" rx="2.5" className="lvm-t-bar-strong" />
          <rect x="128" y="51.5" width="28" height="5" rx="2.5" className="lvm-t-bar-soft" />
        </svg>
      )}

      {route === 'transactions' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="14" y="10" width="96" height="11" rx="5.5" className="lvm-t-row" />
          <rect x="116" y="10" width="50" height="11" rx="5.5" className="lvm-t-bar-tint" />
          <line x1="14" y1="30" x2="166" y2="30" className="lvm-t-rule" />
          <rect x="14" y="36" width="84" height="5" rx="2.5" className="lvm-t-bar-strong" />
          <rect x="132" y="36" width="34" height="5" rx="2.5" className="lvm-t-bar-teal" />
          <line x1="14" y1="47" x2="166" y2="47" className="lvm-t-rule" />
          <rect x="14" y="53" width="68" height="5" rx="2.5" className="lvm-t-bar-soft" />
          <rect x="132" y="53" width="34" height="5" rx="2.5" className="lvm-t-bar-soft" />
        </svg>
      )}

      {route === 'forecast' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <line x1="16" y1="54" x2="164" y2="54" className="lvm-t-rule" />
          <polyline points="22,42 58,36 96,38" className="lvm-t-line-teal" />
          <line x1="96" y1="38" x2="154" y2="20" className="lvm-t-line-violet" strokeDasharray="5 3" />
          <circle cx="22" cy="42" r="3.5" className="lvm-t-dot-teal" />
          <circle cx="58" cy="36" r="3.5" className="lvm-t-dot-teal" />
          <circle cx="96" cy="38" r="3.5" className="lvm-t-dot-teal" />
          <circle cx="154" cy="20" r="4.5" className="lvm-t-ring-est" strokeDasharray="2 2" />
        </svg>
      )}

      {route === 'review' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="14" y="12" width="152" height="22" rx="6" className="lvm-t-row-amber" />
          <circle cx="27" cy="23" r="4" className="lvm-t-dot-amber" />
          <rect x="38" y="19" width="76" height="5" rx="2.5" className="lvm-t-bar-strong" />
          <rect x="38" y="27" width="48" height="3.5" rx="1.75" className="lvm-t-bar-soft" />
          <rect x="14" y="40" width="152" height="18" rx="6" className="lvm-t-row-violet" />
          <circle cx="27" cy="49" r="4" className="lvm-t-dot-violet" />
          <rect x="38" y="46.5" width="90" height="5" rx="2.5" className="lvm-t-bar-strong" />
        </svg>
      )}

      {route === 'import' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="16" y="10" width="148" height="48" rx="8" className="lvm-t-dropzone" strokeDasharray="5 4" />
          <path d="M90 42V24M82 31L90 23L98 31" className="lvm-t-line-teal" />
          <rect x="58" y="46" width="64" height="5" rx="2.5" className="lvm-t-bar-tint" />
        </svg>
      )}

      {route === 'ask' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="14" y="10" width="98" height="18" rx="9" className="lvm-t-bar-tint" />
          <rect x="24" y="16.5" width="72" height="5" rx="2.5" className="lvm-t-bar-teal" />
          <rect x="54" y="34" width="112" height="24" rx="9" className="lvm-t-row" />
          <rect x="64" y="41" width="84" height="4.5" rx="2.25" className="lvm-t-bar-strong" />
          <rect x="64" y="49" width="58" height="4" rx="2" className="lvm-t-bar-soft" />
        </svg>
      )}

      {route === 'evaluation' && (
        <svg viewBox="0 0 180 68" className="lvm-thumb-svg" fill="none">
          <rect x="22" y="38" width="18" height="20" rx="4" className="lvm-t-bar-teal" />
          <rect x="50" y="24" width="18" height="34" rx="4" className="lvm-t-bar-violet" />
          <rect x="78" y="30" width="18" height="28" rx="4" className="lvm-t-bar-cobalt" />
          <rect x="106" y="18" width="18" height="40" rx="4" className="lvm-t-bar-teal" />
          <rect x="134" y="32" width="18" height="26" rx="4" className="lvm-t-bar-amber" />
          <line x1="14" y1="58" x2="166" y2="58" className="lvm-t-rule" />
        </svg>
      )}
    </div>
  )
}

export function DocCoverArt({ variant }: { variant: 'architecture' | 'privacy' | 'verification' }) {
  return (
    <div className={`lvm-doc-cover lvm-doc-cover--${variant}`} aria-hidden="true">
      {variant === 'architecture' && (
        <svg viewBox="0 0 320 116" className="lvm-doc-svg" fill="none">
          <circle cx="256" cy="24" r="78" className="lvm-doc-orb-teal" />
          <circle cx="64" cy="108" r="64" className="lvm-doc-orb-cobalt" />
          <rect x="26" y="28" width="76" height="60" rx="10" className="lvm-doc-glass" />
          <rect x="122" y="20" width="76" height="76" rx="14" className="lvm-doc-glass" />
          <rect x="218" y="34" width="76" height="48" rx="10" className="lvm-doc-glass" />
          <path d="M102 58H122M198 58H218" className="lvm-doc-line" />
        </svg>
      )}

      {variant === 'privacy' && (
        <svg viewBox="0 0 320 116" className="lvm-doc-svg" fill="none">
          <circle cx="84" cy="30" r="82" className="lvm-doc-orb-violet" />
          <circle cx="250" cy="96" r="74" className="lvm-doc-orb-teal" />
          <path d="M160 16L200 32V60C200 83 182 96 160 104C138 96 120 83 120 60V32L160 16Z" className="lvm-doc-glass" />
          <circle cx="160" cy="56" r="10" className="lvm-doc-line-circle" />
          <path d="M160 66V77" className="lvm-doc-line" />
        </svg>
      )}

      {variant === 'verification' && (
        <svg viewBox="0 0 320 116" className="lvm-doc-svg" fill="none">
          <circle cx="220" cy="20" r="74" className="lvm-doc-orb-amber" />
          <circle cx="90" cy="100" r="68" className="lvm-doc-orb-cobalt" />
          <rect x="44" y="22" width="232" height="72" rx="14" className="lvm-doc-glass" />
          <polyline points="68,72 114,56 154,64 202,42 252,36" className="lvm-doc-line-teal" />
          <circle cx="114" cy="56" r="4" className="lvm-t-dot-teal" />
          <circle cx="202" cy="42" r="4" className="lvm-t-dot-violet" />
          <circle cx="252" cy="36" r="4.5" className="lvm-t-ring-est" strokeDasharray="2 2" />
        </svg>
      )}
    </div>
  )
}

export function ClosingRibbonBackdrop() {
  return (
    <div className="lvm-closing-ribbon" aria-hidden="true">
      <svg viewBox="0 0 1200 320" className="lvm-closing-svg" fill="none" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="lvm-close-a" x1="0" y1="0" x2="1200" y2="320" gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="lvm-stop-teal" stopOpacity="0.28" />
            <stop offset="42%" className="lvm-stop-cobalt" stopOpacity="0.22" />
            <stop offset="76%" className="lvm-stop-violet" stopOpacity="0.24" />
            <stop offset="100%" className="lvm-stop-coral" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="lvm-close-b" x1="1200" y1="0" x2="0" y2="320" gradientUnits="userSpaceOnUse">
            <stop offset="0%" className="lvm-stop-amber" stopOpacity="0.18" />
            <stop offset="50%" className="lvm-stop-pearl" stopOpacity="0.8" />
            <stop offset="100%" className="lvm-stop-teal" stopOpacity="0.24" />
          </linearGradient>
        </defs>
        <path
          d="M-40 230 C180 60, 460 300, 740 150 C960 35, 1090 190, 1260 110 L1260 220 C1080 300, 930 140, 720 250 C440 390, 190 150, -40 320 Z"
          fill="url(#lvm-close-a)"
        />
        <path
          d="M-40 120 C240 280, 510 10, 810 170 C990 265, 1110 80, 1260 150 L1260 210 C1100 140, 980 320, 790 225 C500 70, 230 340, -40 185 Z"
          fill="url(#lvm-close-b)"
        />
      </svg>
    </div>
  )
}
