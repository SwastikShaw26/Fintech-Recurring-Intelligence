export function LedgerOrbitIllustration() {
  return (
    <svg
      className="os-art-orbit"
      viewBox="0 0 260 156"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* Ambient recurrence arcs */}
      <circle cx="136" cy="78" r="66" className="os-art-arc os-art-arc--outer fm-radar-ring" strokeDasharray="4 4" />
      <circle cx="136" cy="78" r="48" className="os-art-arc os-art-arc--inner" strokeDasharray="2 3" />

      {/* Background statement sheet */}
      <rect x="64" y="20" width="128" height="106" rx="10" className="os-art-sheet-back" />
      <rect x="80" y="36" width="52" height="6" rx="3" className="os-art-bar-muted" />
      <rect x="80" y="50" width="94" height="4" rx="2" className="os-art-bar-rule" />
      <rect x="80" y="62" width="76" height="4" rx="2" className="os-art-bar-rule" />
      <rect x="80" y="74" width="84" height="4" rx="2" className="os-art-bar-rule" />

      {/* Foreground ledger card */}
      <rect x="92" y="48" width="136" height="84" rx="10" className="os-art-card" />
      <rect x="106" y="62" width="24" height="16" rx="4" className="os-art-chip" />
      <rect x="138" y="64" width="54" height="5" rx="2.5" className="os-art-bar-brand" />
      <rect x="138" y="74" width="38" height="4" rx="2" className="os-art-bar-muted" />

      {/* Mini cadence sparkline */}
      <polyline points="106,112 132,102 158,106 184,94" className="os-art-spark" />
      <polyline points="184,94 210,88" className="os-art-spark os-art-spark--inferred" strokeDasharray="3 2" />
      <circle cx="132" cy="102" r="3" className="os-art-dot-brand" />
      <circle cx="158" cy="106" r="3" className="os-art-dot-brand" />
      <circle cx="184" cy="94" r="3" className="os-art-dot-brand" />
      <circle cx="210" cy="88" r="3.5" className="os-art-dot-inferred" />

      {/* Floating verification & attention nodes */}
      <g className="os-art-float">
        <rect x="26" y="78" width="60" height="24" rx="12" className="os-art-pill" />
        <circle cx="40" cy="90" r="4" className="os-art-dot-positive" />
        <rect x="50" y="88" width="26" height="4" rx="2" className="os-art-bar-muted" />
      </g>
      <circle cx="198" cy="28" r="6" className="os-art-dot-attention" />
      <circle cx="52" cy="36" r="4" className="os-art-dot-inferred" />
    </svg>
  )
}

export function CashRunwayIllustration() {
  return (
    <svg
      className="os-art-mini"
      viewBox="0 0 88 52"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <line x1="8" y1="40" x2="80" y2="40" className="os-art-bar-axis" />
      <line x1="8" y1="22" x2="80" y2="22" className="os-art-arc--inner" strokeDasharray="3 3" />
      <path d="M10 14 L30 14 L30 22 L52 22 L52 32 L76 32" className="os-art-spark os-art-spark--inferred" strokeDasharray="3 2" />
      <circle cx="30" cy="14" r="3" className="os-art-dot-brand" />
      <circle cx="52" cy="22" r="3" className="os-art-dot-inferred" />
      <circle cx="76" cy="32" r="3" className="os-art-dot-attention" />
    </svg>
  )
}

export function StatementLensIllustration() {
  return (
    <svg
      className="os-art-mini"
      viewBox="0 0 88 52"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="6" y="10" width="52" height="32" rx="6" className="os-art-card" />
      <rect x="14" y="18" width="20" height="4" rx="2" className="os-art-bar-brand" />
      <rect x="14" y="26" width="32" height="4" rx="2" className="os-art-bar-muted" />
      <rect x="14" y="34" width="26" height="3" rx="1.5" className="os-art-bar-rule" />
      <circle cx="60" cy="26" r="12" className="os-art-lens" />
      <line x1="69" y1="35" x2="78" y2="44" className="os-art-lens-handle" strokeLinecap="round" />
    </svg>
  )
}
