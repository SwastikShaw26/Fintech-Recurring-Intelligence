import { useEffect, useRef, useState } from 'react'

export function AnimatedNumber({
  value,
  format,
  className,
}: {
  value: number
  format: (n: number) => string
  className?: string
}) {
  const prevRef = useRef<number>(value)
  const [displayValue, setDisplayValue] = useState<number>(value)

  useEffect(() => {
    if (!Number.isFinite(value)) return
    const reduced = typeof window !== 'undefined'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const from = prevRef.current === value ? value * 0.78 : prevRef.current
    prevRef.current = value

    if (reduced || Math.abs(value - from) < 0.01) {
      const raf = window.requestAnimationFrame(() => setDisplayValue(value))
      return () => window.cancelAnimationFrame(raf)
    }

    const duration = 320
    let startTime: number | null = null
    let frameId = 0

    function tick(now: number) {
      if (startTime === null) startTime = now
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplayValue(from + (value - from) * eased)
      if (progress < 1) {
        frameId = window.requestAnimationFrame(tick)
      }
    }

    frameId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frameId)
  }, [value])

  const combined = className ? `tabular-nums ${className}` : 'tabular-nums'
  return <span className={combined}>{Number.isFinite(displayValue) ? format(displayValue) : format(value)}</span>
}
