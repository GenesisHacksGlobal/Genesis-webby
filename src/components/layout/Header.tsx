import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { metaFor, NAV } from '../../data/routes'
import { DELHI } from '../../data/site'
import { delhiYY } from '../../data/words'
import { Roll } from '../ui/Button'
import { onCoverChange } from '../../lib/transition'
import { Menu } from './Menu'
import { LogoMark } from '../ui/Logo'

/** 'light': ink text on a light plate. 'dark': paper text on a dark plate. */
type Tone = 'light' | 'dark'
/** Fired by <Page> when a route's page enters the DOM. */
export const PAGE_EVENT = 'gh:page'

function istClock() {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata', hour12: false }).format(new Date())
}

/** Relative luminance (WCAG) of a theme's --bg: a #rrggbb token, or rgb(). */
function luminance(color: string) {
  const hex = /^#([\da-f]{6})$/i.exec(color)?.[1]
  const rgb = hex ? [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) : color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
  if (rgb?.length !== 3) return null
  const [r, g, b] = rgb.map((x) => {
    const c = x / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Above this luminance ink text has the higher contrast on a plate; below it, paper text does. */
const MIDPOINT = 0.17

/**
 * The section under the bar, and what the bar needs to be readable there. The plate takes the
 * section's own --bg, and the text is ink or paper, whichever has more contrast on it. A section
 * can force a tone with data-header while something of another colour covers it (the ink disc on
 * the home hero); the plate is then plain ink or paper.
 */
function sampleUnderBar(y: number): { tone: Tone; bg: string } | null {
  const hit = document.elementsFromPoint(window.innerWidth / 2, y).find((el) => !el.closest('.hdr, .curtain, .cursor, .menu, .pre, .clock, .skip-link'))
  const section = hit?.closest<HTMLElement>('[data-header], [data-theme], [class*="theme-"]')
  if (!section) return null
  const forced = section.dataset.header
  if (forced === 'dark' || forced === 'light') return { tone: forced, bg: '' }
  const bg = getComputedStyle(section).getPropertyValue('--bg').trim()
  const lum = luminance(bg)
  return lum === null ? null : { tone: lum > MIDPOINT ? 'light' : 'dark', bg }
}

/**
 * Reads the theme of whatever section sits under the header, so the bar is always legible.
 * The tone starts from the route (`dark` in routes.ts), so the pre-rendered bar is right before
 * any script runs. After that it is sampled when a page mounts, on scroll, on resize and after
 * the curtain lifts. The bar is see-through at the very top of a page and gets a solid plate in
 * the section's colour as soon as the page moves. It hides on the way down, returns on the way up.
 */
export function Header() {
  const { pathname } = useLocation()
  const [tone, setTone] = useState<Tone>(() => (metaFor(pathname).dark ? 'dark' : 'light'))
  const [backing, setBacking] = useState('')
  const [hidden, setHidden] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  // Null until mounted: the time is never part of the pre-rendered page.
  const [clock, setClock] = useState<string | null>(null)
  const ref = useRef<HTMLElement>(null)
  const menuBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const tick = () => setClock(istClock())
    tick()
    const t = window.setInterval(tick, 15_000)
    return () => window.clearInterval(t)
  }, [])

  // Sampling: shared by scroll, resize, page mount and curtain reveal.
  const sample = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    let lastY = window.scrollY
    sample.current = () => {
      const y = window.scrollY
      const dy = y - lastY
      if (Math.abs(dy) > 4) {
        setHidden(y > 160 && dy > 0)
        lastY = y
      }
      const h = ref.current?.offsetHeight || 72
      setScrolled(y > 8)
      // Nothing to read while a page is still loading: the bar keeps the tone it has.
      const hit = sampleUnderBar(Math.round(h / 2))
      if (hit) {
        setTone(hit.tone)
        setBacking(hit.bg)
      }
    }
    sample.current()
    let raf = 0
    const queue = () => {
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0
          sample.current()
        })
    }
    const onPage = () => {
      // Before paint: the page that just mounted, from its top.
      lastY = window.scrollY
      setHidden(false)
      sample.current()
      // Again once layout settles (pins, splits).
      requestAnimationFrame(() => requestAnimationFrame(() => sample.current()))
      window.setTimeout(() => sample.current(), 600)
    }
    const offCover = onCoverChange((covered) => {
      if (!covered) {
        queue()
        window.setTimeout(() => sample.current(), 400)
      }
    })
    // Lenis drives native scrolling, so window scroll events cover smooth scroll too.
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    window.addEventListener(PAGE_EVENT, onPage)
    return () => {
      offCover()
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      window.removeEventListener(PAGE_EVENT, onPage)
      cancelAnimationFrame(raf)
    }
  }, [])

  useEffect(() => setOpen(false), [pathname])

  return (
    <>
      <header
        ref={ref}
        className={`hdr hdr--${open ? 'dark' : tone} ${hidden && !open ? 'is-hidden' : ''} ${scrolled || open ? 'is-scrolled' : ''}`}
        style={backing && !open ? ({ '--hdr-bg': backing } as CSSProperties) : undefined}
      >
        <div className="hdr__bar wrap">
          <Link to="/" className="hdr__logo" aria-label="Genesis Hacks, home">
            <LogoMark className="hdr__mark" />
            <span className="hdr__word">
              <Roll>Genesis</Roll>
            </span>
          </Link>
          <nav className="hdr__nav" aria-label="Primary">
            {NAV.primary.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => `hdr__link ${isActive ? 'is-active' : ''}`}>
                <Roll>{l.label}</Roll>
              </NavLink>
            ))}
          </nav>
          <div className="hdr__right">
            <span className="hdr__clock mono">
              <span className="hdr__pulse" aria-hidden="true" />
              <span className="sr-only">India time</span>
              <span aria-hidden="true">IST</span> {clock ?? '--:--'}
            </span>
            <Link to={DELHI.path} className="hdr__cta mono" data-magnetic>
              <Roll>Delhi ’{delhiYY}</Roll>
            </Link>
            <button ref={menuBtn} type="button" className="hdr__menu mono" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen((v) => !v)} data-magnetic>
              <span className="hdr__burger" aria-hidden="true">
                <span />
                <span />
              </span>
              <Roll>{open ? 'Close' : 'Menu'}</Roll>
            </button>
          </div>
        </div>
      </header>
      <Menu open={open} onClose={() => setOpen(false)} trigger={menuBtn} />
    </>
  )
}
