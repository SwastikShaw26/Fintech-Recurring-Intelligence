import { useId, useMemo, useState } from 'react'
import { AlertCircle, ArrowRight } from 'lucide-react'
import type { AppRouteId } from '../routing.ts'
import { ledgerCurrency, ledgerMoney } from './ledgerViewModel.ts'
import { buildCommitmentForecast } from './milestones.ts'
import {
  CashRunwayIllustration,
  LedgerOrbitIllustration,
  StatementLensIllustration,
} from './OverviewIllustrations.tsx'
import './OverviewStudio.css'

type AnyRecord = Record<string, unknown>
type StudioTabId = 'pulse' | 'savings' | 'runway' | 'descriptor'
type PulseMode = 'cadence' | 'billing' | 'review'
type SavingsHorizon = 'monthly' | 'annual'
type DescriptorStep = 1 | 2 | 3

const METADATA_TOKEN_RE = /^(UPI|AUTOPAY|NACH|IMPS|ECS|ACH|POS|NEFT|RTGS|MANDATE|REF|TXN|DR|CR|BIL|PAY|\d{4,}|[A-Z]{2,}\d{3,})$/i

function extractTokens(raw: string): { metadata: string[]; core: string } {
  const parts = raw.split(/[/\s*|,;:-]+/).filter(Boolean)
  const metadata: string[] = []
  const coreParts: string[] = []
  for (const part of parts) {
    if (METADATA_TOKEN_RE.test(part)) {
      metadata.push(part)
    } else {
      coreParts.push(part)
    }
  }
  return {
    metadata: metadata.slice(0, 5),
    core: coreParts.length > 0 ? coreParts.join(' ') : raw,
  }
}

function numVal(value: unknown): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function commitmentLabel(item: AnyRecord): string {
  return String(
    item.display_name ?? item.merchant ?? item.name ?? item.description ?? item.commitment_id ?? 'Unknown merchant',
  )
}

function commitmentAnnual(item: AnyRecord): number {
  if (typeof item.estimated_annual_cost === 'number' && Number.isFinite(item.estimated_annual_cost)) {
    return Math.max(0, item.estimated_annual_cost)
  }
  const amount = Math.abs(numVal(item.typical_amount))
  const cadence = String(item.cadence ?? '').toLowerCase()
  if (cadence.includes('monthly')) return amount * 12
  if (cadence.includes('quarterly')) return amount * 4
  if (cadence.includes('annual') || cadence.includes('yearly')) return amount
  return 0
}

function commitmentMonthly(item: AnyRecord): number {
  return commitmentAnnual(item) / 12
}

export function OverviewHeroBanner({
  privateMode,
  demoMode,
  hostedMode,
  commitmentCount,
  transactionCount,
  alertCount,
  onNavigate,
}: {
  privateMode: boolean
  demoMode: boolean
  hostedMode: boolean
  commitmentCount: number
  transactionCount: number
  alertCount: number
  onNavigate: (route: AppRouteId) => void
}) {
  return (
    <section className="os-hero" aria-label="Workspace overview banner">
      <div className="os-hero-copy">
        <div className="os-hero-meta">
          <span className={hostedMode ? 'mode-badge mode-badge--hosted' : demoMode ? 'mode-badge mode-badge--synthetic' : 'mode-badge mode-badge--local'}>
            {privateMode ? 'Private statement data' : 'Synthetic transaction data'}
          </span>
          <span className="os-chip tabular-nums">{commitmentCount} patterns</span>
          <span className="os-chip tabular-nums">{transactionCount} transactions</span>
          <span className="os-chip os-chip--attention tabular-nums">{alertCount} review signals</span>
        </div>

        <h2 className="os-hero-title">
          {privateMode ? 'Active statement ledger, ready for review' : 'Recurring ledger intelligence, ready for review'}
        </h2>
        <p className="os-hero-sub">
          Observed debits stay linked as evidence while future charges remain clearly labeled estimates.
        </p>

        <div className="os-hero-actions">
          {!demoMode && (
            <button type="button" className="primary-button os-chip-btn" onClick={() => onNavigate('import')}>
              Import statement
            </button>
          )}
          <button type="button" className="secondary-button os-chip-btn" onClick={() => onNavigate('forecast')}>
            Inspect forecast
          </button>
          <button type="button" className="secondary-button os-chip-btn" onClick={() => onNavigate('review')}>
            Review signals
          </button>
          <button type="button" className="text-button os-chip-link" onClick={() => onNavigate('ask')}>
            Ask FinSight
            <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="os-hero-art fm-ledger-grid-bg">
        <LedgerOrbitIllustration />
      </div>
    </section>
  )
}

function SpendPulseTab({
  commitments,
  currency,
  onSelectCommitment,
}: {
  commitments: AnyRecord[]
  currency: string
  onSelectCommitment: (item: AnyRecord) => void
}) {
  const [pulseMode, setPulseMode] = useState<PulseMode>('cadence')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const buckets = useMemo(() => {
    const map = new Map<string, { key: string; label: string; total: number; items: AnyRecord[]; inferred?: boolean }>()

    for (const item of commitments) {
      const amount = commitmentAnnual(item)
      let key: string
      let label: string
      let inferred = false

      if (pulseMode === 'cadence') {
        const cadence = String(item.cadence ?? 'unknown').toLowerCase()
        key = cadence
        label = cadence ? cadence.charAt(0).toUpperCase() + cadence.slice(1) : 'Unknown'
        inferred = cadence === 'irregular' || cadence === 'unknown'
      } else if (pulseMode === 'billing') {
        const day = Number(item.billing_anchor_day)
        if (Number.isFinite(day) && day >= 1 && day <= 31) {
          if (day <= 7) { key = 'd1'; label = 'Days 1–7' }
          else if (day <= 14) { key = 'd2'; label = 'Days 8–14' }
          else if (day <= 21) { key = 'd3'; label = 'Days 15–21' }
          else { key = 'd4'; label = 'Days 22–31' }
        } else {
          key = 'unfitted'
          label = 'No anchor'
          inferred = true
        }
      } else {
        const flagged = Boolean(item.review_required)
        key = flagged ? 'flagged' : 'clear'
        label = flagged ? 'Needs review' : 'Standard'
        inferred = flagged
      }

      const current = map.get(key) ?? { key, label, total: 0, items: [], inferred }
      current.total += amount
      current.items.push(item)
      map.set(key, current)
    }

    return [...map.values()].sort((a, b) => b.total - a.total)
  }, [commitments, pulseMode])

  if (commitments.length === 0) {
    return <p className="os-empty">No detected commitments loaded yet. Import a CSV or refresh analysis to explore Spend Pulse.</p>
  }

  const grandTotal = buckets.reduce((sum, bucket) => sum + bucket.total, 0)
  const maxVal = Math.max(...buckets.map(bucket => bucket.total), 1)
  const activeBucket = buckets.find(bucket => bucket.key === selectedKey) ?? buckets[0]
  const svgW = 460
  const plotBottom = 128
  const maxBarH = 92
  const slotW = buckets.length > 0 ? Math.min(92, (svgW - 48) / buckets.length) : 80
  const startX = (svgW - slotW * buckets.length) / 2

  return (
    <div className="os-tab-stack">
      <div className="os-inner-toolbar">
        <div className="os-segmented" role="group" aria-label="Spend pulse grouping">
          {([
            ['cadence', 'By cadence'],
            ['billing', 'Billing day spread'],
            ['review', 'Review exposure'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="os-seg-btn"
              aria-pressed={pulseMode === key}
              onClick={() => { setPulseMode(key); setSelectedKey(null) }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="os-muted-meta tabular-nums">
          Annualized estimate: {ledgerMoney(grandTotal, currency)}
        </span>
      </div>

      <div className="os-split">
        <div className="os-chart-box">
          <svg className="os-svg" viewBox="0 0 460 156" role="group" aria-label="Spend pulse bar chart">
            <line x1="20" y1={plotBottom} x2="440" y2={plotBottom} className="os-axis-line" />
            <line x1="20" y1={plotBottom - maxBarH} x2="440" y2={plotBottom - maxBarH} className="os-grid-line" />
            <line x1="20" y1={plotBottom - maxBarH / 2} x2="440" y2={plotBottom - maxBarH / 2} className="os-grid-line" />

            {buckets.map((bucket, idx) => {
              const barW = Math.max(24, slotW - 18)
              const x = startX + idx * slotW + (slotW - barW) / 2
              const height = grandTotal > 0 ? Math.max(6, (bucket.total / maxVal) * maxBarH) : 6
              const y = plotBottom - height
              const active = bucket.key === activeBucket.key
              const share = grandTotal > 0 ? `${(bucket.total / grandTotal * 100).toFixed(1)}%` : '0%'
              return (
                <g
                  key={bucket.key}
                  role="button"
                  tabIndex={0}
                  aria-pressed={active}
                  aria-label={`${bucket.label}: ${ledgerMoney(bucket.total, currency)}, ${share}`}
                  className="os-bar-group"
                  onClick={() => setSelectedKey(bucket.key)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedKey(bucket.key)
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={height}
                    rx="5"
                    className={
                      active
                        ? 'os-bar fm-bar-rise is-active'
                        : bucket.inferred
                          ? 'os-bar fm-bar-rise is-inferred'
                          : 'os-bar fm-bar-rise'
                    }
                    strokeDasharray={bucket.inferred ? '4 2' : undefined}
                  />
                  <text x={x + barW / 2} y="146" textAnchor="middle" className="os-svg-label">
                    {bucket.label}
                  </text>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="os-inspector" aria-live="polite">
          <div className="os-inspector-head">
            <strong>{activeBucket.label}</strong>
            <span className={activeBucket.inferred ? 'badge-inferred' : 'badge-confirmed'}>
              {grandTotal > 0 ? `${(activeBucket.total / grandTotal * 100).toFixed(1)}% share` : 'No estimate'}
            </span>
          </div>
          <p className="os-inspector-val tabular-nums">{ledgerMoney(activeBucket.total, currency)}</p>
          <p className="os-inspector-sub">
            {activeBucket.items.length} {activeBucket.items.length === 1 ? 'commitment' : 'commitments'} · Select to trace evidence:
          </p>
          <div className="os-merchant-chips">
            {activeBucket.items.slice(0, 8).map((item, idx) => (
              <button
                key={String(item.commitment_id ?? idx)}
                type="button"
                className="os-merchant-chip"
                onClick={() => onSelectCommitment(item)}
              >
                {commitmentLabel(item)}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function WhatIfSavingsTab({
  commitments,
  currency,
  onSelectCommitment,
}: {
  commitments: AnyRecord[]
  currency: string
  onSelectCommitment: (item: AnyRecord) => void
}) {
  const [horizon, setHorizon] = useState<SavingsHorizon>('monthly')
  const [pausedIds, setPausedIds] = useState<string[]>([])

  const ranked = useMemo(() => {
    return [...commitments]
      .filter(item => commitmentAnnual(item) > 0)
      .sort((a, b) => commitmentAnnual(b) - commitmentAnnual(a))
  }, [commitments])

  const capped = ranked.slice(0, 10)
  const hiddenCount = Math.max(0, ranked.length - capped.length)

  if (capped.length === 0) {
    return <p className="os-empty">No commitments with annualized estimates are loaded yet.</p>
  }

  const valueFor = (item: AnyRecord) => (horizon === 'annual' ? commitmentAnnual(item) : commitmentMonthly(item))
  const baseline = capped.reduce((sum, item) => sum + valueFor(item), 0)
  const savings = capped
    .filter(item => pausedIds.includes(String(item.commitment_id)))
    .reduce((sum, item) => sum + valueFor(item), 0)
  const remaining = Math.max(0, baseline - savings)
  const barW = 400
  const remainingW = baseline > 0 ? Math.round((remaining / baseline) * barW) : 0
  const savingsW = Math.max(0, barW - remainingW)

  function toggle(id: string) {
    setPausedIds(current => (current.includes(id) ? current.filter(x => x !== id) : [...current, id]))
  }

  function selectFlagged() {
    setPausedIds(capped.filter(item => Boolean(item.review_required)).map(item => String(item.commitment_id)))
  }

  return (
    <div className="os-tab-stack">
      <div className="os-inner-toolbar">
        <div className="os-segmented" role="group" aria-label="Savings horizon">
          <button type="button" className="os-seg-btn" aria-pressed={horizon === 'monthly'} onClick={() => setHorizon('monthly')}>
            Monthly
          </button>
          <button type="button" className="os-seg-btn" aria-pressed={horizon === 'annual'} onClick={() => setHorizon('annual')}>
            Annual
          </button>
        </div>
        <div className="os-quick-btns">
          <button type="button" className="secondary-button os-chip-btn" onClick={selectFlagged}>
            Select flagged
          </button>
          <button type="button" className="text-button-subtle" onClick={() => setPausedIds([])}>
            Reset all
          </button>
        </div>
      </div>

      {hiddenCount > 0 && (
        <p className="os-muted-meta">Showing top 10 detected patterns ({hiddenCount} more omitted from this simulator).</p>
      )}

      <div className="os-kpi-strip" aria-live="polite">
        <div>
          <span>Baseline ({horizon})</span>
          <strong className="tabular-nums">{ledgerMoney(baseline, currency)}</strong>
        </div>
        <div>
          <span>Remaining if paused</span>
          <strong className="tabular-nums">{ledgerMoney(remaining, currency)}</strong>
        </div>
        <div>
          <span>Conditional savings</span>
          <strong className="tabular-nums os-val-positive">{ledgerMoney(savings, currency)}</strong>
        </div>
      </div>

      <svg className="os-svg" viewBox="0 0 400 32" role="img" aria-label={`Remaining ${ledgerMoney(remaining, currency)}, conditional savings ${ledgerMoney(savings, currency)}`}>
        <rect x="0" y="6" width="400" height="20" rx="5" className="os-bar-track" />
        <rect x="0" y="6" width={remainingW} height="20" rx="5" className="os-bar-remaining" />
        {savingsW > 0 && <rect x={remainingW} y="6" width={savingsW} height="20" rx="4" className="os-bar-saved" />}
      </svg>

      <div className="os-checklist">
        {capped.map(item => {
          const id = String(item.commitment_id)
          const checked = pausedIds.includes(id)
          return (
            <div key={id} className={checked ? 'os-check-item is-checked' : 'os-check-item'}>
              <label>
                <input type="checkbox" checked={checked} onChange={() => toggle(id)} />
                <span className="os-check-title">{commitmentLabel(item)}</span>
                {Boolean(item.review_required) && <span className="badge-attention">Review</span>}
              </label>
              <div className="os-check-right">
                <span className="tabular-nums os-check-amount">{ledgerMoney(valueFor(item), currency)}</span>
                <button type="button" className="text-button-subtle" onClick={() => onSelectCommitment(item)}>
                  Inspect
                </button>
              </div>
            </div>
          )
        })}
      </div>

      <div className="os-revoked-note">
        <span className="badge-revoked">Reminder</span>
        <p>Simulations do not cancel mandates. Verify cancellation with your bank, issuer, or provider.</p>
      </div>
    </div>
  )
}

function LiquidityRunwayTab({
  commitments,
  currency,
  asOf,
}: {
  commitments: AnyRecord[]
  currency: string
  asOf: string
}) {
  const sliderId = useId()
  const forecastEntries = useMemo(() => {
    const raw = buildCommitmentForecast(commitments, asOf).entries
    return raw.flatMap((entry, idx) => {
      if (entry.amount === null) return []
      const dayOffset = Math.max(0, Math.min(30, Math.round((Date.parse(entry.date) - Date.parse(asOf)) / 86_400_000)))
      return [{ id: `${entry.date}-${idx}`, date: entry.date, dayOffset, amount: entry.amount, name: commitmentLabel(entry.commitment) }]
    }).sort((a, b) => a.dayOffset - b.dayOffset)
  }, [commitments, asOf])

  const peakTotal = forecastEntries.reduce((sum, entry) => sum + entry.amount, 0)
  const sliderMax = Math.max(500, Math.ceil((peakTotal * 1.6) / 500) * 500)
  const [buffer, setBuffer] = useState<number>(() => Math.round(peakTotal))
  const [selectedDay, setSelectedDay] = useState<number | null>(null)

  const clampedBuffer = Math.min(buffer, sliderMax)

  if (forecastEntries.length === 0) {
    return (
      <div className="os-empty-block">
        <CashRunwayIllustration />
        <p>No upcoming 30-day recurring estimates are available to project liquidity runway.</p>
      </div>
    )
  }

  const endBalance = clampedBuffer - peakTotal
  const svgW = 460
  const svgH = 148
  const padL = 24
  const padR = 20
  const plotW = svgW - padL - padR
  const xFor = (day: number) => padL + (day / 30) * plotW
  const minVal = Math.min(0, endBalance)
  const maxVal = Math.max(clampedBuffer, 1)
  const span = Math.max(maxVal - minVal, 1)
  const yFor = (val: number) => 20 + ((maxVal - val) / span) * 100
  const zeroY = yFor(0)

  let running = clampedBuffer
  const points: string[] = [`${xFor(0)},${yFor(running)}`]
  const markers: { day: number; x: number; y: number; total: number; names: string[] }[] = []
  const byDay = new Map<number, typeof forecastEntries>()
  for (const entry of forecastEntries) {
    const group = byDay.get(entry.dayOffset) ?? []
    group.push(entry)
    byDay.set(entry.dayOffset, group)
  }

  for (const [day, group] of [...byDay.entries()].sort((a, b) => a[0] - b[0])) {
    const x = xFor(day)
    points.push(`${x},${yFor(running)}`)
    const dayTotal = group.reduce((sum, item) => sum + item.amount, 0)
    running -= dayTotal
    points.push(`${x},${yFor(running)}`)
    markers.push({ day, x, y: yFor(running), total: dayTotal, names: group.map(g => g.name) })
  }
  points.push(`${xFor(30)},${yFor(running)}`)

  const activeMarker = markers.find(marker => marker.day === selectedDay) ?? markers[0]

  return (
    <div className="os-tab-stack">
      <div className="os-inner-toolbar">
        <div className="os-runway-title">
          <CashRunwayIllustration />
          <div>
            <div className="os-slider-head">
              <label htmlFor={sliderId} className="os-label">Starting buffer</label>
              <strong className="tabular-nums">{ledgerMoney(clampedBuffer, currency)}</strong>
            </div>
            <input
              id={sliderId}
              type="range"
              min="0"
              max={sliderMax}
              step={Math.max(50, Math.round(sliderMax / 40))}
              value={clampedBuffer}
              className="os-range"
              onChange={(event) => setBuffer(Number(event.target.value))}
            />
          </div>
        </div>

        <div className="os-quick-btns">
          <button type="button" className="secondary-button os-chip-btn" onClick={() => setBuffer(Math.round(peakTotal * 0.7))}>
            Tight
          </button>
          <button type="button" className="secondary-button os-chip-btn" onClick={() => setBuffer(Math.round(peakTotal))}>
            Matched
          </button>
          <button type="button" className="secondary-button os-chip-btn" onClick={() => setBuffer(Math.round(peakTotal * 1.5))}>
            1.5× Cushion
          </button>
        </div>
      </div>

      <div className="os-split">
        <div className="os-chart-box">
          <svg className="os-svg" viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label={`30-day estimated liquidity curve ending at ${ledgerMoney(endBalance, currency)}`}>
            {endBalance < 0 && (
              <rect x={padL} y={zeroY} width={plotW} height={Math.max(0, 120 - zeroY)} className="os-shortfall-band" />
            )}
            <line x1={padL} y1={zeroY} x2={svgW - padR} y2={zeroY} className="os-zero-line" strokeDasharray="3 3" />
            <polyline points={points.join(' ')} className={endBalance >= 0 ? 'os-runway-line' : 'os-runway-line is-danger'} strokeDasharray="5 3" />
            {markers.map(marker => (
              <g
                key={marker.day}
                role="button"
                tabIndex={0}
                aria-pressed={marker.day === activeMarker.day}
                aria-label={`Day +${marker.day}: ${ledgerMoney(marker.total, currency)}`}
                className="os-bar-group"
                onClick={() => setSelectedDay(marker.day)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelectedDay(marker.day)
                  }
                }}
              >
                <circle cx={marker.x} cy={marker.y} r="12" className="os-hit" />
                <circle cx={marker.x} cy={marker.y} r={marker.day === activeMarker.day ? 6 : 4.5} className="os-runway-dot" />
              </g>
            ))}
            <text x={padL} y="140" className="os-svg-label">Today</text>
            <text x={svgW - padR} y="140" textAnchor="end" className="os-svg-label">+30 days</text>
          </svg>
        </div>

        <div className="os-inspector" aria-live="polite">
          <div className="os-inspector-head">
            <span className={endBalance >= 0 ? 'badge-confirmed' : 'badge-danger'}>
              {endBalance >= 0
                ? 'Buffer covers 30d estimates'
                : `Estimated shortfall of ${ledgerMoney(Math.abs(endBalance), currency)}`}
            </span>
          </div>
          <p className="os-inspector-val tabular-nums">{ledgerMoney(peakTotal, currency)}</p>
          <p className="os-inspector-sub">
            Total estimated debits in next 30 days. Selected cluster (day +{activeMarker.day}): <strong>{ledgerMoney(activeMarker.total, currency)}</strong> — {activeMarker.names.join(', ')}.
          </p>
        </div>
      </div>
    </div>
  )
}

function DescriptorLensTab({
  transactions,
  demoMode,
  onNavigate,
}: {
  transactions: AnyRecord[]
  demoMode: boolean
  onNavigate: (route: AppRouteId) => void
}) {
  const candidates = useMemo(() => {
    const seen = new Set<string>()
    const rows: { id: string; description: string; flagged: boolean }[] = []
    for (const tx of transactions) {
      const desc = typeof tx.description === 'string' ? tx.description.trim() : ''
      if (!desc || seen.has(desc)) continue
      seen.add(desc)
      rows.push({ id: String(tx.transaction_id ?? desc), description: desc, flagged: Boolean(tx.review_required) })
    }
    rows.sort((a, b) => Number(b.flagged) - Number(a.flagged))
    return rows.slice(0, 6)
  }, [transactions])

  const [selectedIdx, setSelectedIdx] = useState(0)
  const [step, setStep] = useState<DescriptorStep>(2)

  if (candidates.length === 0) {
    return (
      <div className="os-empty-block">
        <StatementLensIllustration />
        <p>No transaction descriptors are loaded yet. Import a CSV or load sample data to inspect descriptors.</p>
      </div>
    )
  }

  const active = candidates[Math.min(selectedIdx, candidates.length - 1)]
  const parsed = extractTokens(active.description)

  return (
    <div className="os-tab-stack">
      <div className="os-inner-toolbar">
        <div className="os-runway-title">
          <StatementLensIllustration />
          <div className="os-segmented" role="group" aria-label="Descriptor inspection step">
            {([1, 2, 3] as const).map(num => (
              <button key={num} type="button" className="os-seg-btn" aria-pressed={step === num} onClick={() => setStep(num)}>
                {num === 1 ? '1. Raw line' : num === 2 ? '2. Metadata tokens' : '3. Core candidate'}
              </button>
            ))}
          </div>
        </div>
        <span className="badge-inferred">Read-only preview · Confirm links in Review</span>
      </div>

      <div className="os-merchant-chips" role="group" aria-label="Loaded transaction descriptors">
        {candidates.map((row, idx) => (
          <button
            key={row.id}
            type="button"
            className={idx === selectedIdx ? 'os-merchant-chip is-selected' : 'os-merchant-chip'}
            aria-pressed={idx === selectedIdx}
            onClick={() => setSelectedIdx(idx)}
          >
            {row.description.slice(0, 28)}
            {row.description.length > 28 ? '…' : ''}
          </button>
        ))}
      </div>

      <div className="os-inspector" aria-live="polite">
        {step === 1 && <code className="os-code-line">{active.description}</code>}
        {step === 2 && (
          <div className="os-token-wrap">
            <div>
              <span className="os-mini-label">Recognized tokens (heuristic preview)</span>
              <div className="os-merchant-chips">
                {parsed.metadata.length > 0
                  ? parsed.metadata.map(token => <span key={token} className="mono-meta">{token}</span>)
                  : <span className="os-muted-meta">No common banking prefixes detected</span>}
              </div>
            </div>
            <div>
              <span className="os-mini-label">Isolated descriptor text</span>
              <code className="os-code-line">{parsed.core}</code>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <span className="os-mini-label">Candidate descriptor for manual review</span>
            <p className="os-inspector-val">{parsed.core}</p>
          </div>
        )}

        <div className="os-quick-btns">
          <button type="button" className="secondary-button os-chip-btn" onClick={() => onNavigate('review')}>
            Open Review
          </button>
          {!demoMode && (
            <button type="button" className="text-button" onClick={() => onNavigate('import')}>
              Open Import statement
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export function OverviewInteractiveStudio({
  commitments,
  transactions,
  summaryCurrency,
  asOf,
  demoMode,
  loading,
  onSelectCommitment,
  onNavigate,
}: {
  commitments: AnyRecord[]
  transactions: AnyRecord[]
  summaryCurrency: unknown
  asOf: string
  demoMode: boolean
  loading: boolean
  onSelectCommitment: (item: AnyRecord) => void
  onNavigate: (route: AppRouteId) => void
}) {
  const [activeTab, setActiveTab] = useState<StudioTabId>('pulse')
  const currency = ledgerCurrency(summaryCurrency)

  return (
    <section className="panel os-studio" aria-label="Interactive Fintech Studio">
      <div className="os-studio-head">
        <div>
          <h2>Interactive Fintech Studio</h2>
          <p>Explore loaded commitments, run what-if pauses, and stress-test a 30-day cash buffer.</p>
        </div>
        <span className="badge-inferred">Live data · Simulations are estimates</span>
      </div>

      <div className="os-tabs" role="tablist" aria-label="Interactive Fintech Studio tabs">
        {([
          ['pulse', 'Spend Pulse'],
          ['savings', 'What-If Savings'],
          ['runway', 'Liquidity Runway'],
          ['descriptor', 'Descriptor Lens'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className="os-tab-btn"
            onClick={() => setActiveTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div key={activeTab} className="os-studio-body fm-tab-panel-in">
        {loading ? (
          <div className="skeleton skeleton-card" role="status" aria-label="Loading interactive studio" />
        ) : activeTab === 'pulse' ? (
          <SpendPulseTab commitments={commitments} currency={currency} onSelectCommitment={onSelectCommitment} />
        ) : activeTab === 'savings' ? (
          <WhatIfSavingsTab commitments={commitments} currency={currency} onSelectCommitment={onSelectCommitment} />
        ) : activeTab === 'runway' ? (
          <LiquidityRunwayTab commitments={commitments} currency={currency} asOf={asOf} />
        ) : (
          <DescriptorLensTab transactions={transactions} demoMode={demoMode} onNavigate={onNavigate} />
        )}
      </div>

      <div className="os-studio-foot">
        <AlertCircle size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>All simulations run in browser memory without modifying saved statements or server data.</span>
      </div>
    </section>
  )
}
