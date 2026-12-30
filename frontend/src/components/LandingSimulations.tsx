import { useId, useState } from 'react'
import { AlertCircle, ArrowRight, Check } from 'lucide-react'
import type { AppRouteId } from '../routing.ts'
import './LandingSimulations.css'

type LabTabId = 'descriptor' | 'pattern' | 'calendar' | 'buffer'
type DescriptorStep = 1 | 2 | 3
type LinkDecision = 'unconfirmed' | 'confirmed' | 'separate'
type PatternScenarioId = 'monthly' | 'price_change' | 'duplicate' | 'gap'
type AnchorDay = 15 | 29 | 30 | 31
type TargetMonthId = 'feb28' | 'feb29' | 'apr30' | 'mar31'
type PrivacyModeId = 'synthetic' | 'local' | 'hosted'

const DESCRIPTOR_SAMPLES = [
  {
    id: 'streaming',
    label: 'Streaming autopay',
    raw: 'UPI/AUTOPAY/4182/REF990418 STREAMFLOW MEDIA',
    tokens: ['UPI', 'AUTOPAY', 'REF990418'],
    core: 'STREAMFLOW MEDIA',
    candidate: 'StreamFlow Media (monthly)',
    note: 'Separating gateway channel codes leaves the merchant name clear without merging automatically.',
  },
  {
    id: 'cloud',
    label: 'Cloud mandate',
    raw: 'POS/MANDATE/88412 CLOUDVAULT STORAGE PVT',
    tokens: ['POS', 'MANDATE', '88412'],
    core: 'CLOUDVAULT STORAGE PVT',
    candidate: 'CloudVault Storage',
    note: 'Recognized payment prefixes are moved into metadata tags; original descriptor stays preserved.',
  },
  {
    id: 'telecom',
    label: 'Telecom NACH',
    raw: 'NACH-DR-0029184472 NOVATEL FIBER BILL',
    tokens: ['NACH-DR', '0029184472'],
    core: 'NOVATEL FIBER BILL',
    candidate: 'NovaTel Fiber',
    note: 'Reference numbers never serve as permanent mandate IDs across billing cycles.',
  },
  {
    id: 'aggregator',
    label: 'Payment aggregator',
    raw: 'RAZORPAY*PAY-773109 MEMBER DESK',
    tokens: ['RAZORPAY*', 'PAY-773109'],
    core: 'MEMBER DESK',
    candidate: 'Ambiguous aggregator charge',
    note: 'Generic gateway wrappers abstain from automatic linking and wait for user review.',
  },
] as const

interface PatternNode {
  readonly id: string
  readonly date: string
  readonly amount: string
  readonly interval: string
  readonly kind: 'observed' | 'inferred' | 'attention'
  readonly x: number
  readonly y: number
  readonly explanation: string
}

const PATTERN_SCENARIOS: Readonly<Record<PatternScenarioId, {
  label: string
  badge: string
  badgeClass: string
  summary: string
  nodes: readonly PatternNode[]
}>> = {
  monthly: {
    label: 'Monthly cadence',
    badge: 'Inference · Monthly',
    badgeClass: 'badge-inferred',
    summary: 'Three observed monthly debits produce a dashed future slot estimate.',
    nodes: [
      { id: 'm1', date: '2026-09-05', amount: '₹649', interval: 'Start', kind: 'observed', x: 56, y: 86, explanation: 'First observed debit matching the descriptor.' },
      { id: 'm2', date: '2026-10-05', amount: '₹649', interval: '30 days', kind: 'observed', x: 168, y: 86, explanation: 'Second debit confirms a 30-day spacing candidate.' },
      { id: 'm3', date: '2026-11-05', amount: '₹649', interval: '31 days', kind: 'observed', x: 280, y: 86, explanation: 'Third debit establishes monthly cadence within ±3 days drift.' },
      { id: 'm4', date: '2026-12-05', amount: '₹649', interval: 'Est. +30d', kind: 'inferred', x: 392, y: 86, explanation: 'Projected billing slot — estimate only, not a confirmed bank charge.' },
    ],
  },
  price_change: {
    label: 'Sustained price change',
    badge: 'Review · Price shift',
    badgeClass: 'badge-attention',
    summary: 'Two earlier debits at ₹499 followed by two recent debits at ₹649 (+30%).',
    nodes: [
      { id: 'p1', date: '2026-08-12', amount: '₹499', interval: 'Start', kind: 'observed', x: 56, y: 102, explanation: 'Baseline amount recorded in earlier pair.' },
      { id: 'p2', date: '2026-09-12', amount: '₹499', interval: '31 days', kind: 'observed', x: 168, y: 102, explanation: 'Consistent baseline debit before shift.' },
      { id: 'p3', date: '2026-10-12', amount: '₹649', interval: '30 days', kind: 'attention', x: 280, y: 58, explanation: 'Amount jumped +₹150 (+30.1%) versus earlier pair.' },
      { id: 'p4', date: '2026-11-12', amount: '₹649', interval: '31 days', kind: 'attention', x: 392, y: 58, explanation: 'Sustained higher amount triggers review signal.' },
    ],
  },
  duplicate: {
    label: 'Possible duplicate',
    badge: 'Review · Duplicate',
    badgeClass: 'badge-attention',
    summary: 'Two identical debits on the same date, merchant descriptor, and payment method.',
    nodes: [
      { id: 'd1', date: '2026-10-08', amount: '₹329', interval: 'Start', kind: 'observed', x: 64, y: 86, explanation: 'Regular monthly debit observed.' },
      { id: 'd2', date: '2026-11-08', amount: '₹329', interval: '31 days', kind: 'attention', x: 224, y: 74, explanation: 'First same-day debit of ₹329.' },
      { id: 'd3', date: '2026-11-08', amount: '₹329', interval: '0 days', kind: 'attention', x: 266, y: 100, explanation: 'Second identical debit on the same date — verify with bank/provider.' },
      { id: 'd4', date: '2026-12-08', amount: '₹329', interval: 'Est. +30d', kind: 'inferred', x: 392, y: 86, explanation: 'Projected next slot assuming regular cadence continues.' },
    ],
  },
  gap: {
    label: 'Charge after a gap',
    badge: 'Review · Billing gap',
    badgeClass: 'badge-attention',
    summary: 'An earlier monthly interval followed by a long gap (>= 1.65x nominal cadence).',
    nodes: [
      { id: 'g1', date: '2026-06-14', amount: '₹1,199', interval: 'Start', kind: 'observed', x: 56, y: 86, explanation: 'Earlier recurring charge observed.' },
      { id: 'g2', date: '2026-07-14', amount: '₹1,199', interval: '30 days', kind: 'observed', x: 148, y: 86, explanation: 'Cadence-consistent interval established.' },
      { id: 'g3', date: '2026-11-14', amount: '₹1,199', interval: '123 days', kind: 'attention', x: 320, y: 86, explanation: 'Gap of 4 months before debit appeared again — check missing statements or plan pause.' },
      { id: 'g4', date: '2026-12-14', amount: '₹1,199', interval: 'Est. +30d', kind: 'inferred', x: 400, y: 86, explanation: 'Estimated next slot if the pattern resumed.' },
    ],
  },
} as const

const TARGET_MONTHS: Readonly<Record<TargetMonthId, {
  label: string
  short: string
  days: number
  prevName: string
  prevDays: number
  nextName: string
  startWeekday: number
}>> = {
  feb28: { label: 'Feb (28d)', short: 'Feb', days: 28, prevName: 'Jan', prevDays: 31, nextName: 'Mar', startWeekday: 0 },
  feb29: { label: 'Feb (Leap 29d)', short: 'Feb (Leap)', days: 29, prevName: 'Jan', prevDays: 31, nextName: 'Mar', startWeekday: 6 },
  apr30: { label: 'Apr (30d)', short: 'Apr', days: 30, prevName: 'Mar', prevDays: 31, nextName: 'May', startWeekday: 2 },
  mar31: { label: 'Mar (31d)', short: 'Mar', days: 31, prevName: 'Feb', prevDays: 28, nextName: 'Apr', startWeekday: 0 },
} as const

const BUFFER_ITEMS = [
  { id: 'stream', name: 'StreamFlow Media', cadence: 'Monthly', amount: 649 },
  { id: 'cloud', name: 'CloudVault Storage', cadence: 'Monthly', amount: 499 },
  { id: 'news', name: 'Daily Ledger Digest', cadence: 'Monthly', amount: 329 },
  { id: 'fitness', name: 'FitPulse Club', cadence: 'Monthly', amount: 1199 },
] as const

const PRIVACY_PIPELINE: Readonly<Record<PrivacyModeId, {
  label: string
  badgeClass: string
  summary: string
  csvActive: boolean
  browserNote: string
  serverLabel: string
  serverNote: string
  storageLabel: string
  storageNote: string
  arrowLabel: string
}>> = {
  synthetic: {
    label: 'Synthetic demo',
    badgeClass: 'mode-badge mode-badge--synthetic',
    summary: 'Bundled sample transactions load directly into the workspace. Private CSV import is disabled in the synthetic Docker profile.',
    csvActive: false,
    browserNote: 'Displays bundled sample data',
    serverLabel: 'Demo FastAPI',
    serverNote: 'Synthetic fixtures only',
    storageLabel: 'No user storage',
    storageNote: 'Import routes return 404',
    arrowLabel: 'Read-only',
  },
  local: {
    label: 'Local app',
    badgeClass: 'mode-badge mode-badge--local',
    summary: 'CSV preview stays in this browser tab. Mapped columns go to loopback FastAPI (127.0.0.1). Named SQLite saves are opt-in, stored outside the repo, and unencrypted.',
    csvActive: true,
    browserNote: 'Preview stays in tab',
    serverLabel: 'Loopback FastAPI',
    serverNote: '127.0.0.1 mapped rows',
    storageLabel: 'Optional SQLite',
    storageNote: 'Outside repo · Unencrypted',
    arrowLabel: 'Mapped only',
  },
  hosted: {
    label: 'Hosted pilot',
    badgeClass: 'mode-badge mode-badge--hosted',
    summary: 'After HTTPS sign-in, mapped columns go to the configured host. Explicit saves write encrypted PostgreSQL snapshots with retention, versioning, and period-aligned comparisons.',
    csvActive: true,
    browserNote: 'Preview stays in tab',
    serverLabel: 'HTTPS Hosted API',
    serverNote: 'Session token required',
    storageLabel: 'PostgreSQL',
    storageNote: 'AES-GCM · Versioned',
    arrowLabel: 'HTTPS + Auth',
  },
} as const

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const

function DescriptorSandbox() {
  const [sampleId, setSampleId] = useState<string>(DESCRIPTOR_SAMPLES[0].id)
  const [step, setStep] = useState<DescriptorStep>(2)
  const [decision, setDecision] = useState<LinkDecision>('unconfirmed')

  const sample = DESCRIPTOR_SAMPLES.find(item => item.id === sampleId) ?? DESCRIPTOR_SAMPLES[0]

  function selectSample(id: string) {
    setSampleId(id)
    setDecision('unconfirmed')
  }

  return (
    <div className="ls-panel-grid">
      <div className="ls-controls">
        <div className="ls-control-group">
          <span className="ls-control-label">Synthetic statement string</span>
          <div className="ls-pill-row" role="group" aria-label="Sample bank descriptors">
            {DESCRIPTOR_SAMPLES.map(item => (
              <button
                key={item.id}
                type="button"
                className="ls-pill"
                aria-pressed={sample.id === item.id}
                onClick={() => selectSample(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ls-control-group">
          <span className="ls-control-label">Inspection step</span>
          <div className="ls-step-tabs" role="group" aria-label="Descriptor parsing step">
            {([1, 2, 3] as const).map(num => (
              <button
                key={num}
                type="button"
                className="ls-step-tab"
                aria-pressed={step === num}
                onClick={() => setStep(num)}
              >
                {num === 1 ? '1. Raw string' : num === 2 ? '2. Strip metadata' : '3. Review candidate'}
              </button>
            ))}
          </div>
        </div>

        <div className="ls-decision-row">
          <button
            type="button"
            className="primary-button ls-action-btn"
            onClick={() => setDecision('confirmed')}
          >
            Confirm link
          </button>
          <button
            type="button"
            className="secondary-button ls-action-btn"
            onClick={() => setDecision('separate')}
          >
            Keep separate
          </button>
          <button
            type="button"
            className="text-button-subtle"
            onClick={() => setDecision('unconfirmed')}
          >
            Reset
          </button>
        </div>
      </div>

      <div className="ls-stage" aria-live="polite">
        <div className="ls-stage-header">
          <span className="ls-stage-kicker">Descriptor pipeline</span>
          {decision === 'confirmed' ? (
            <span className="badge-confirmed">User-confirmed</span>
          ) : decision === 'separate' ? (
            <span className="mode-badge mode-badge--synthetic">Kept separate</span>
          ) : (
            <span className="badge-inferred">Unconfirmed link</span>
          )}
        </div>

        <svg className="ls-flow-svg" viewBox="0 0 420 58" role="img" aria-label={`Descriptor parsing at step ${step}`}>
          <line x1="58" y1="26" x2="362" y2="26" className="ls-flow-track" />
          <line
            x1="58"
            y1="26"
            x2={step === 1 ? 58 : step === 2 ? 210 : 362}
            y2="26"
            className="ls-flow-progress"
          />
          {[
            { num: 1, cx: 58, label: 'Raw' },
            { num: 2, cx: 210, label: 'Metadata' },
            { num: 3, cx: 362, label: 'Candidate' },
          ].map(node => (
            <g key={node.num}>
              <circle
                cx={node.cx}
                cy="26"
                r="10"
                className={step >= node.num ? 'ls-flow-node is-active' : 'ls-flow-node'}
              />
              <text x={node.cx} y="50" textAnchor="middle" className="ls-flow-text">{node.label}</text>
            </g>
          ))}
        </svg>

        <div className="ls-descriptor-box">
          {step === 1 && <code className="ls-raw-line">{sample.raw}</code>}

          {step === 2 && (
            <div className="ls-token-breakdown">
              <div className="ls-token-group">
                <span className="ls-mini-label">Recognized metadata (internal)</span>
                <div className="ls-token-row">
                  {sample.tokens.map(token => (
                    <span key={token} className="mono-meta">{token}</span>
                  ))}
                </div>
              </div>
              <div className="ls-token-group">
                <span className="ls-mini-label">Core descriptor (preserved)</span>
                <code className="ls-core-line">{sample.core}</code>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="ls-candidate-row">
              <div>
                <span className="ls-mini-label">Core descriptor</span>
                <code className="ls-core-line">{sample.core}</code>
              </div>
              <ArrowRight size={16} strokeWidth={1.75} className="ls-inline-arrow" aria-hidden="true" />
              <div>
                <span className="ls-mini-label">Review suggestion</span>
                <strong className="ls-candidate-name">{sample.candidate}</strong>
              </div>
            </div>
          )}
        </div>

        <p className="ls-stage-note">{sample.note} Links are never applied automatically.</p>
      </div>
    </div>
  )
}

function PatternTraceSimulator() {
  const [scenarioId, setScenarioId] = useState<PatternScenarioId>('monthly')
  const [activeNodeId, setActiveNodeId] = useState<string>(PATTERN_SCENARIOS.monthly.nodes[3].id)

  const scenario = PATTERN_SCENARIOS[scenarioId]
  const activeNode = scenario.nodes.find(node => node.id === activeNodeId) ?? scenario.nodes[0]

  function switchScenario(nextId: PatternScenarioId) {
    setScenarioId(nextId)
    setActiveNodeId(PATTERN_SCENARIOS[nextId].nodes[0].id)
  }

  return (
    <div className="ls-panel-stack">
      <div className="ls-pill-row" role="group" aria-label="Pattern trace scenarios">
        {(Object.keys(PATTERN_SCENARIOS) as PatternScenarioId[]).map(key => (
          <button
            key={key}
            type="button"
            className="ls-pill"
            aria-pressed={scenarioId === key}
            onClick={() => switchScenario(key)}
          >
            {PATTERN_SCENARIOS[key].label}
          </button>
        ))}
      </div>

      <div className="ls-stage">
        <div className="ls-stage-header">
          <span className="ls-stage-kicker">{scenario.summary}</span>
          <span className={scenario.badgeClass}>{scenario.badge}</span>
        </div>

        <div className="ls-trace-wrap" role="region" aria-label={`${scenario.label} timeline`}>
          <svg className="ls-trace-svg" viewBox="0 0 460 144">
            <line x1="28" y1="118" x2="432" y2="118" className="ls-axis-line" />
            <line x1="28" y1="58" x2="432" y2="58" className="ls-grid-line" />
            <line x1="28" y1="86" x2="432" y2="86" className="ls-grid-line" />

            {scenario.nodes.slice(0, -1).map((node, index) => {
              const next = scenario.nodes[index + 1]
              const dashed = next.kind === 'inferred'
              return (
                <line
                  key={`${node.id}-${next.id}`}
                  x1={node.x}
                  y1={node.y}
                  x2={next.x}
                  y2={next.y}
                  className={dashed ? 'ls-trace-line is-inferred' : 'ls-trace-line'}
                  strokeDasharray={dashed ? '5 3' : undefined}
                />
              )
            })}

            {scenario.nodes.map(node => {
              const selected = node.id === activeNode.id
              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  aria-label={`${node.date}, ${node.amount}, ${node.kind}`}
                  className="ls-trace-node"
                  onClick={() => setActiveNodeId(node.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setActiveNodeId(node.id)
                    }
                  }}
                >
                  <circle cx={node.x} cy={node.y} r="18" className="ls-trace-hit" />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={selected ? 9 : 7}
                    className={`ls-trace-dot is-${node.kind}`}
                    strokeDasharray={node.kind === 'inferred' ? '3 2' : undefined}
                  />
                  <text x={node.x} y="135" textAnchor="middle" className="ls-flow-text">
                    {node.date.slice(5)}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="ls-inspector" aria-live="polite">
          <div className="ls-inspector-facts">
            <span className="mono-meta">{activeNode.date}</span>
            <strong className="tabular-nums">{activeNode.amount}</strong>
            <span className="ls-inspector-interval">{activeNode.interval}</span>
            <span className={
              activeNode.kind === 'observed'
                ? 'badge-confirmed'
                : activeNode.kind === 'inferred'
                  ? 'badge-inferred'
                  : 'badge-attention'
            }>
              {activeNode.kind === 'observed' ? 'Observed' : activeNode.kind === 'inferred' ? 'Estimate' : 'Review signal'}
            </span>
          </div>
          <p className="ls-stage-note">{activeNode.explanation}</p>
        </div>
      </div>
    </div>
  )
}

function CalendarSlotSimulator() {
  const [anchor, setAnchor] = useState<AnchorDay>(31)
  const [monthId, setMonthId] = useState<TargetMonthId>('feb28')

  const month = TARGET_MONTHS[monthId]
  const fittedDay = Math.min(anchor, month.days)
  const clamped = fittedDay !== anchor
  const cells = Array.from({ length: month.days }, (_, index) => index + 1)
  const leadingBlanks = Array.from({ length: month.startWeekday }, (_, index) => index)

  return (
    <div className="ls-panel-grid">
      <div className="ls-controls">
        <div className="ls-control-group">
          <span className="ls-control-label">Billing anchor day</span>
          <div className="ls-pill-row" role="group" aria-label="Billing anchor day">
            {([15, 29, 30, 31] as const).map(day => (
              <button
                key={day}
                type="button"
                className="ls-pill tabular-nums"
                aria-pressed={anchor === day}
                onClick={() => setAnchor(day)}
              >
                {day}th
              </button>
            ))}
          </div>
        </div>

        <div className="ls-control-group">
          <span className="ls-control-label">Target billing month</span>
          <div className="ls-pill-row" role="group" aria-label="Target billing month">
            {(Object.keys(TARGET_MONTHS) as TargetMonthId[]).map(key => (
              <button
                key={key}
                type="button"
                className="ls-pill"
                aria-pressed={monthId === key}
                onClick={() => setMonthId(key)}
              >
                {TARGET_MONTHS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="ls-stage-note-box" aria-live="polite">
          <div className="ls-stage-header">
            <span className="badge-inferred">Estimated billing slot</span>
            {clamped && <span className="badge-attention">Short-month fit</span>}
          </div>
          <p className="ls-stage-note">
            {clamped
              ? `Anchor day ${anchor} exceeds ${month.short} (${month.days} days). FinSight clamps the slot to day ${fittedDay} without shifting future ${anchor}-day months.`
              : `Anchor day ${anchor} fits directly on day ${fittedDay} of ${month.short}. Posting drift of ±3 days is handled separately.`}
          </p>
        </div>

        <svg className="ls-shift-svg" viewBox="0 0 360 54" role="img" aria-label={`Slot shifts from day ${anchor} to day ${fittedDay}`}>
          <line x1="24" y1="30" x2="336" y2="30" className="ls-axis-line" />
          <circle cx={24 + (anchor - 15) * 18} cy="30" r="6" className="ls-shift-anchor" />
          <text x={24 + (anchor - 15) * 18} y="16" textAnchor="middle" className="ls-flow-text">
            Anchor {anchor}
          </text>
          {clamped && (
            <path
              d={`M ${24 + (anchor - 15) * 18} 30 Q ${(24 + (anchor - 15) * 18 + 24 + (fittedDay - 15) * 18) / 2} 8 ${24 + (fittedDay - 15) * 18} 30`}
              className="ls-shift-arc"
            />
          )}
          <circle cx={24 + (fittedDay - 15) * 18} cy="30" r="7" className={clamped ? 'ls-shift-fitted is-clamped' : 'ls-shift-fitted'} />
          <text x={24 + (fittedDay - 15) * 18} y="49" textAnchor="middle" className="ls-flow-text">
            Slot {fittedDay}
          </text>
        </svg>
      </div>

      <div className="ls-stage">
        <div className="ls-cal-head">
          <span className="ls-cal-adj">{month.prevName} ({month.prevDays}d)</span>
          <strong>{month.label}</strong>
          <span className="ls-cal-adj">{month.nextName}</span>
        </div>

        <div className="ls-cal-weekdays" aria-hidden="true">
          {WEEKDAYS.map((day, idx) => (
            <span key={`${day}-${idx}`}>{day}</span>
          ))}
        </div>

        <div className="ls-cal-grid">
          {leadingBlanks.map(blank => (
            <span key={`b-${blank}`} className="ls-cal-blank" aria-hidden="true" />
          ))}
          {cells.map(day => {
            const isSlot = day === fittedDay
            const isDriftWindow = Math.abs(day - fittedDay) <= 3 && !isSlot
            return (
              <div
                key={day}
                className={
                  isSlot
                    ? clamped
                      ? 'ls-cal-day is-slot is-clamped tabular-nums'
                      : 'ls-cal-day is-slot tabular-nums'
                    : isDriftWindow
                      ? 'ls-cal-day is-drift tabular-nums'
                      : 'ls-cal-day tabular-nums'
                }
              >
                {day}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function CashBufferSimulator() {
  const sliderId = useId()
  const [buffer, setBuffer] = useState(2000)
  const [pausedIds, setPausedIds] = useState<string[]>([])
  const [revokedSample, setRevokedSample] = useState(false)

  const totalAll = BUFFER_ITEMS.reduce((sum, item) => sum + item.amount, 0)
  const savedMonthly = BUFFER_ITEMS
    .filter(item => pausedIds.includes(item.id))
    .reduce((sum, item) => sum + item.amount, 0)
  const remainingMonthly = totalAll - savedMonthly
  const diff = buffer - remainingMonthly
  const maxScale = Math.max(5000, totalAll)
  const barWidth = 400
  const remainingW = Math.round((remainingMonthly / maxScale) * barWidth)
  const savedW = Math.round((savedMonthly / maxScale) * barWidth)
  const thresholdX = Math.round((buffer / maxScale) * barWidth)

  function togglePaused(id: string) {
    setPausedIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id],
    )
  }

  return (
    <div className="ls-panel-grid">
      <div className="ls-controls">
        <div className="ls-control-group">
          <div className="ls-slider-head">
            <label htmlFor={sliderId} className="ls-control-label">Cash buffer target</label>
            <strong className="tabular-nums ls-slider-value">₹{buffer.toLocaleString('en-IN')}</strong>
          </div>
          <input
            id={sliderId}
            type="range"
            min="0"
            max="5000"
            step="100"
            value={buffer}
            className="ls-range"
            onChange={(event) => setBuffer(Number(event.target.value))}
          />
        </div>

        <fieldset className="ls-checklist">
          <legend className="ls-control-label">Simulate cancelling or pausing</legend>
          {BUFFER_ITEMS.map(item => {
            const checked = pausedIds.includes(item.id)
            return (
              <label key={item.id} className={checked ? 'ls-check-row is-checked' : 'ls-check-row'}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => togglePaused(item.id)}
                />
                <span className="ls-check-name">{item.name}</span>
                <span className="ls-check-amount tabular-nums">₹{item.amount.toLocaleString('en-IN')}</span>
              </label>
            )
          })}
        </fieldset>

        <div className="ls-revoked-demo">
          <button
            type="button"
            className="secondary-button ls-action-btn"
            aria-pressed={revokedSample}
            onClick={() => setRevokedSample(current => !current)}
          >
            {revokedSample ? <Check size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
            {revokedSample ? 'Undo user-reported mark' : 'Mark sample as revoked'}
          </button>
          {revokedSample && (
            <span className="badge-revoked">Marked as revoked (user-reported)</span>
          )}
        </div>
      </div>

      <div className="ls-stage" aria-live="polite">
        <div className="ls-stage-header">
          <span className="ls-stage-kicker">Buffer simulation · Illustrative INR</span>
          <span className={diff >= 0 ? 'badge-confirmed' : 'badge-danger'}>
            {diff >= 0
              ? `Within buffer (+₹${diff.toLocaleString('en-IN')})`
              : `Buffer shortfall (-₹${Math.abs(diff).toLocaleString('en-IN')})`}
          </span>
        </div>

        <div className="ls-kpi-row">
          <div>
            <span className="ls-mini-label">Remaining / mo</span>
            <strong className="tabular-nums ls-kpi-val">₹{remainingMonthly.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span className="ls-mini-label">Conditional savings / mo</span>
            <strong className="tabular-nums ls-kpi-val ls-kpi-positive">₹{savedMonthly.toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span className="ls-mini-label">Conditional / yr</span>
            <strong className="tabular-nums ls-kpi-val">₹{(savedMonthly * 12).toLocaleString('en-IN')}</strong>
          </div>
        </div>

        <svg className="ls-buffer-svg" viewBox="0 0 400 54" role="img" aria-label={`Remaining obligations ${remainingMonthly}, conditional savings ${savedMonthly}, buffer line at ${buffer}`}>
          <rect x="0" y="16" width="400" height="18" rx="4" className="ls-bar-track" />
          <rect x="0" y="16" width={remainingW} height="18" rx="4" className={diff >= 0 ? 'ls-bar-remaining' : 'ls-bar-shortfall'} />
          {savedW > 0 && (
            <rect x={remainingW} y="16" width={savedW} height="18" rx="3" className="ls-bar-saved" />
          )}
          <line x1={thresholdX} y1="6" x2={thresholdX} y2="44" className="ls-threshold-line" />
          <text x={Math.min(Math.max(thresholdX, 34), 366)} y="53" textAnchor="middle" className="ls-flow-text">
            Buffer ₹{buffer.toLocaleString('en-IN')}
          </text>
        </svg>

        <p className="ls-stage-note">
          Conditional savings are illustrative estimates—actual charges stop only after
          provider or bank confirmation. Verify mandate status directly with your issuer.
        </p>
      </div>
    </div>
  )
}

export function LandingInteractiveLab({
  demoMode,
  onNavigate,
}: {
  demoMode: boolean
  onNavigate: (route: AppRouteId) => void
}) {
  const [activeTab, setActiveTab] = useState<LabTabId>('descriptor')

  return (
    <div className="ls-lab-shell">
      <div className="ls-lab-toolbar">
        <div className="ls-lab-tabs" role="tablist" aria-label="Interactive simulation lab">
          {([
            ['descriptor', 'Descriptor resolver'],
            ['pattern', 'Pattern trace'],
            ['calendar', 'Calendar slot fit'],
            ['buffer', 'Cash buffer & savings'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              className="ls-lab-tab"
              onClick={() => setActiveTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="mode-badge mode-badge--synthetic">
          Illustrative simulation · Synthetic data
        </span>
      </div>

      <div className="ls-lab-body">
        {activeTab === 'descriptor' && <DescriptorSandbox />}
        {activeTab === 'pattern' && <PatternTraceSimulator />}
        {activeTab === 'calendar' && <CalendarSlotSimulator />}
        {activeTab === 'buffer' && <CashBufferSimulator />}
      </div>

      <div className="ls-lab-footer">
        <div className="ls-lab-footer-note">
          <AlertCircle size={15} strokeWidth={1.75} aria-hidden="true" />
          <span>Interactive previews run entirely in your browser tab with no API requests.</span>
        </div>
        <div className="ls-lab-footer-actions">
          <button
            type="button"
            className="primary-button ls-action-btn"
            onClick={() => onNavigate('overview')}
          >
            Try this on Synthetic Demo
            <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
          </button>
          {!demoMode && (
            <button
              type="button"
              className="secondary-button ls-action-btn"
              onClick={() => onNavigate('import')}
            >
              Import your own CSV
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function PrivacyPipelineDiagram() {
  const [mode, setMode] = useState<PrivacyModeId>('local')
  const info = PRIVACY_PIPELINE[mode]

  return (
    <div className="ls-pipeline-card">
      <div className="ls-pipeline-top">
        <div className="ls-pipeline-tabs" role="tablist" aria-label="Data mode pipeline">
          {(['synthetic', 'local', 'hosted'] as const).map(key => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={mode === key}
              className="ls-pipeline-tab"
              onClick={() => setMode(key)}
            >
              {PRIVACY_PIPELINE[key].label}
            </button>
          ))}
        </div>
        <span className={info.badgeClass}>{info.label}</span>
      </div>

      <div className="ls-pipeline-svg-wrap">
        <svg className="ls-pipeline-svg" viewBox="0 0 760 124" role="img" aria-label={`${info.label} data pipeline diagram`}>
          {/* Connecting lines */}
          <line x1="164" y1="58" x2="212" y2="58" className={info.csvActive ? 'ls-pipe-line is-active' : 'ls-pipe-line is-dim'} strokeDasharray={info.csvActive ? undefined : '4 3'} />
          <line x1="364" y1="58" x2="412" y2="58" className="ls-pipe-line is-active" />
          <line x1="564" y1="58" x2="612" y2="58" className={mode === 'synthetic' ? 'ls-pipe-line is-dim' : 'ls-pipe-line is-active'} strokeDasharray={mode === 'synthetic' ? '4 3' : undefined} />
          <text x="388" y="46" textAnchor="middle" className="ls-flow-text">{info.arrowLabel}</text>

          {/* Node 1: CSV Input */}
          <rect x="12" y="20" width="152" height="76" rx="10" className={info.csvActive ? 'ls-pipe-box is-active' : 'ls-pipe-box is-dim'} />
          <text x="88" y="48" textAnchor="middle" className="ls-pipe-title">CSV Input</text>
          <text x="88" y="68" textAnchor="middle" className="ls-pipe-sub">
            {info.csvActive ? 'User-selected UTF-8' : 'Disabled in demo Docker'}
          </text>

          {/* Node 2: Browser Tab Preview */}
          <rect x="212" y="20" width="152" height="76" rx="10" className="ls-pipe-box is-active" />
          <text x="288" y="48" textAnchor="middle" className="ls-pipe-title">Browser Tab</text>
          <text x="288" y="68" textAnchor="middle" className="ls-pipe-sub">{info.browserNote}</text>

          {/* Node 3: App Server */}
          <rect x="412" y="20" width="152" height="76" rx="10" className={`ls-pipe-box is-${mode}`} />
          <text x="488" y="48" textAnchor="middle" className="ls-pipe-title">{info.serverLabel}</text>
          <text x="488" y="68" textAnchor="middle" className="ls-pipe-sub">{info.serverNote}</text>

          {/* Node 4: Storage */}
          <rect x="612" y="20" width="136" height="76" rx="10" className={mode === 'synthetic' ? 'ls-pipe-box is-dim' : `ls-pipe-box is-${mode}`} />
          <text x="680" y="48" textAnchor="middle" className="ls-pipe-title">{info.storageLabel}</text>
          <text x="680" y="68" textAnchor="middle" className="ls-pipe-sub">{info.storageNote}</text>
        </svg>
      </div>

      <p className="ls-pipeline-summary" aria-live="polite">{info.summary}</p>
    </div>
  )
}
