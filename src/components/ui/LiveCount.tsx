import { useLayoutEffect, useRef, useState } from 'react'
import { isReduced } from '../../lib/motion'
import { EVENT_TOTALS } from '../../data/site'

/** 'Registrations at events…' → 'registrations at events…' mid-sentence; an acronym keeps its capitals. */
const midSentence = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s)

/**
 * An odometer for a running total. Each digit is a reel that spins up to its place when the
 * number scrolls into view; a tag says the figure is a running total, counted from events up to
 * the newest one in the archive (EVENT_TOTALS.latestLabel). The figure is not live data, so
 * nothing on it claims to be live.
 * Pass the rounded threshold the label shows (HEADLINE.registrationsFloor), so the reels stop on
 * exactly the text of HEADLINE.registrationsLabel; the component adds the '+'.
 * At size "m" (a stat row next to plain Stats) the tag sits under the label and the scan rule is
 * dropped, so the number shares a baseline with its neighbours.
 */
export function LiveCount({ value, label, size = 'xl', className = '', upTo = EVENT_TOTALS.latestLabel }: { value: number; label: string; size?: 'xl' | 'm'; className?: string; upTo?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // Starts on the real figure, so the server HTML and a visitor who is already looking at it never see zeros.
  const [on, setOn] = useState(true)
  const text = new Intl.NumberFormat('en-IN').format(value)

  useLayoutEffect(() => {
    const el = ref.current
    // Only a counter still below the screen winds back to zero, to spin up when it arrives.
    if (!el || isReduced() || el.getBoundingClientRect().top < window.innerHeight) return
    setOn(false)
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) {
        setOn(true)
        io.disconnect()
      }
    }, { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const tag = (
    <span className="live__tag mono" aria-hidden="true">
      <i />
      Still counting · events to {upTo}
    </span>
  )
  let digit = 0
  return (
    <div ref={ref} className={`live live--${size} ${on ? 'is-on' : ''} ${className}`}>
      <span className="sr-only">
        {text}+ {midSentence(label)}, to {upTo}, and still counting
      </span>
      {size === 'xl' && tag}
      <span className="live__num display" aria-hidden="true">
        {text.split('').map((ch, i) => {
          if (!/\d/.test(ch)) return <span key={i} className="live__sep">{ch}</span>
          const n = Number(ch)
          const d = digit++
          return (
            <span key={i} className="live__reel">
              <span className="live__strip" style={{ transform: `translateY(${on ? -(20 + n) : 0}em)`, transitionDelay: `${d * 110}ms` }}>
                {Array.from({ length: 30 }, (_, k) => (
                  <span key={k}>{k % 10}</span>
                ))}
              </span>
            </span>
          )
        })}
        <span className="live__plus">+</span>
      </span>
      <span className="live__label mono" aria-hidden="true">
        {label}
      </span>
      {size === 'm' ? tag : <span className="live__scan" aria-hidden="true" />}
    </div>
  )
}
