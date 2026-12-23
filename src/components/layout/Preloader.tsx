import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from '../../lib/motion'
import { markCovered, markRevealed } from '../../lib/transition'
import { lockScroll } from '../../lib/scroll'
import { DELHI, EVENT_HOURS } from '../../data/site'
import './Preloader.css'

/**
 * The intro is skipped once the CSS cover is about to clear by itself (0.9 s after it was painted), so a
 * slow phone goes straight from the cover to the page and never sees the page covered twice.
 */
const COVER_MS = 800
const inTime = () => {
  const painted = performance.getEntriesByType('paint')[0]?.startTime ?? performance.now()
  return performance.now() - painted < COVER_MS
}

const html = typeof document === 'undefined' ? null : document.documentElement

// public/motion-pref.js decided before first paint whether the intro plays (home page, first page view
// of the session, full motion). Read once, before any page mounts, so page intros wait for it.
const PLAY = !!html?.classList.contains('intro') && inTime()
if (PLAY) markCovered()
else html?.classList.remove('intro')

/** Hours as a clock face: 6.5 → '06:30'. */
const face = (h: number) => {
  const m = Math.round(h * 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

const CLOCK_END = 0.95
const SPLIT_AT = 1.0

/**
 * The home page's opening, once per session: the event clock runs from 00:00 to its last hour, then the
 * frame splits along the horizon and the page is already there. About 1.5 s; any key or press skips it.
 */
export function Preloader() {
  // Off on the server and on the first client render, so hydration matches the server HTML. The
  // overlay replaces the CSS cover in a layout effect, before the next paint.
  const [on, setOn] = useState(false)
  const num = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const bottom = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!PLAY) return
    html!.classList.remove('intro')
    if (inTime()) setOn(true)
    else markRevealed()
  }, [])

  useEffect(() => {
    if (!on) return
    lockScroll(true)
    const clock = { h: 0 }
    const tl = gsap.timeline({
      onComplete: () => {
        lockScroll(false)
        setOn(false)
      },
    })
    tl.from('.pre__mono', { opacity: 0, y: 12, duration: 0.4, stagger: 0.05, ease: 'expo.out' }, 0)
      .to(clock, {
        h: EVENT_HOURS,
        duration: CLOCK_END,
        ease: 'power2.inOut',
        onUpdate: () => {
          if (num.current) num.current.textContent = face(clock.h)
        },
      }, 0)
      .to(bar.current, { scaleX: 1, duration: CLOCK_END, ease: 'power2.inOut' }, 0)
      .to(inner.current, { opacity: 0, duration: 0.2, ease: 'power2.in' }, SPLIT_AT)
      .call(markRevealed, [], SPLIT_AT + 0.1)
      .to(top.current, { yPercent: -100, duration: 0.5, ease: 'power3.inOut' }, SPLIT_AT + 0.05)
      .to(bottom.current, { yPercent: 100, duration: 0.5, ease: 'power3.inOut' }, SPLIT_AT + 0.05)

    const skip = () => {
      if (tl.time() < SPLIT_AT) tl.seek(SPLIT_AT)
    }
    window.addEventListener('keydown', skip)
    window.addEventListener('pointerdown', skip)
    // If the app unmounts mid-intro, the page is still given back.
    return () => {
      window.removeEventListener('keydown', skip)
      window.removeEventListener('pointerdown', skip)
      if (tl.progress() === 1) return
      tl.kill()
      lockScroll(false)
      markRevealed()
    }
  }, [on])

  if (!on) return null
  return (
    <div className="pre" aria-hidden="true">
      <div ref={top} className="pre__half pre__half--top" />
      <div ref={bottom} className="pre__half pre__half--bottom" />
      <div ref={inner} className="pre__inner">
        <div className="pre__row">
          <span className="pre__mono mono">Genesis Hacks · India</span>
          <span className="pre__mono mono">{`${DELHI.name} · ${DELHI.whenShort}`}</span>
        </div>
        <div className="pre__center">
          <span ref={num} className="pre__num display">
            {face(0)}
          </span>
        </div>
        <div className="pre__row">
          <span className="pre__mono mono">Starting the clock</span>
          <span className="pre__track">
            <span ref={bar} className="pre__bar" />
          </span>
          <span className="pre__mono mono">{face(EVENT_HOURS)}</span>
        </div>
      </div>
    </div>
  )
}
