import { useEffect, useRef, useState } from 'react'
import { ScrollTrigger } from '../../lib/motion'
import { getLenis, scrollToY } from '../../lib/scroll'
import { EVENT_HOURS, clockStamp, wallTime } from '../../data/site'
import { CHAPTERS } from './chapters'

type Chapter = { el: HTMLElement; label: string; hour: number; top: number }

const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')

/**
 * The home page is one hackathon weekend on the story clock (EVENT_HOURS long, hour zero at
 * Saturday 09:00 IST; the chapters and their hours are in chapters.ts). This readout is the
 * narrator: it turns scroll position into story time, names the chapter, and doubles as chapter
 * navigation. Times are 24-hour, like every other stamp on the site.
 */
export function ScrollClock() {
  const [chapters, setChapters] = useState<Array<{ label: string; hour: number }>>([])
  const [active, setActive] = useState(0)
  const [hidden, setHidden] = useState(true)
  const stamp = useRef<HTMLSpanElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const list = useRef<Chapter[]>([])
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const measure = () => {
      const els = Array.from(document.querySelectorAll<HTMLElement>('.home [data-chapter]'))
      list.current = els.map((el) => {
        // A pinned section reports its fixed position; its spacer keeps the real one.
        const box = el.parentElement?.classList.contains('pin-spacer') ? el.parentElement : el
        return { el, label: el.dataset.chapter || '', hour: Number(el.dataset.hour || 0), top: box.getBoundingClientRect().top + window.scrollY }
      })
      setChapters(list.current.map(({ label, hour }) => ({ label, hour })))
      update()
    }
    let last = -1
    const update = () => {
      const L = list.current
      if (!L.length) return
      const y = window.scrollY + window.innerHeight * 0.5
      let i = 0
      while (i < L.length - 1 && y >= L[i + 1].top) i++
      const a = L[i]
      const b = L[i + 1]
      const frac = b ? Math.min(1, Math.max(0, (y - a.top) / (b.top - a.top))) : 1
      const hour = b ? a.hour + frac * (b.hour - a.hour) : a.hour
      if (stamp.current) stamp.current.textContent = clockStamp(hour)
      if (time.current) time.current.textContent = wallTime(hour)
      if (bar.current) bar.current.style.transform = `scaleY(${hour / EVENT_HOURS})`
      if (i !== last) {
        last = i
        setActive(i)
      }
      const ftr = document.querySelector('.ftr')
      // Never sit on top of content: if a heading, text or a card is under the clock, step aside.
      const over = covers()
      // The story has its own plate counter, so the clock steps aside while it plays.
      const inStory = a.el.classList.contains('novel--live') && a.el.getBoundingClientRect().top <= 1
      setHidden(over || inStory || window.scrollY < window.innerHeight * 0.25 || (!!ftr && ftr.getBoundingClientRect().top < window.innerHeight * 0.85))
    }
    const CONTENT = 'h1,h2,h3,h4,p,li,dt,dd,figure:not(.npanel),figcaption,table,a,button,summary,img,label,.live,.spons__window,.nend,.plate,.paper,.doc,.ticket,.ledger,.tallyfig,.where,.prule,.pmast'
    // It may sit on a picture: the story's photographs, the printed room and the sculpture.
    const PICTURE = '.npanel__frame, .lineup__stage, .mani--live'
    const covers = () => {
      const el = ref.current
      if (!el) return false
      const r = el.getBoundingClientRect()
      const pts: Array<[number, number]> = [[r.left + 4, r.top + 4], [r.right - 4, r.top + 4], [r.left + r.width / 2, r.top + r.height / 2], [r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4]]
      return pts.some(([x, y]) =>
        document.elementsFromPoint(x, y).some((hit) => !hit.closest('.clock, .hdr, .cursor, .curtain') && !!hit.closest(CONTENT) && !hit.closest(PICTURE)),
      )
    }
    // Text that fades in after the last scroll event may land under the clock, so look once more when the page is still.
    let still = 0
    const onScroll = () => {
      update()
      window.clearTimeout(still)
      still = window.setTimeout(update, 1200)
    }
    ScrollTrigger.addEventListener('refresh', measure)
    const t = window.setTimeout(measure, 300)
    const lenis = getLenis()
    lenis?.on('scroll', onScroll)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      ScrollTrigger.removeEventListener('refresh', measure)
      window.clearTimeout(t)
      window.clearTimeout(still)
      lenis?.off('scroll', onScroll)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const go = (i: number) => {
    const c = list.current[i]
    if (c) scrollToY(c.top + 2)
  }

  return (
    <aside ref={ref} className={`clock ${hidden ? 'is-hidden' : ''}`} inert={hidden} aria-label="Story clock and chapters">
      <span className="clock__rail" aria-hidden="true">
        <span ref={bar} className="clock__fill" />
      </span>
      <div className="clock__read">
        <span ref={stamp} className="clock__stamp mono" aria-hidden="true">
          {clockStamp(0)}
        </span>
        <span className="clock__chapter">{chapters[active]?.label ?? CHAPTERS[0].name}</span>
        <span ref={time} className="clock__time mono" aria-hidden="true">
          {wallTime(0)}
        </span>
      </div>
      <nav className="clock__nav" aria-label="Chapters">
        <ol>
          {chapters.map((c, i) => (
            <li key={c.label}>
              <button type="button" className={i === active ? 'is-active' : ''} onClick={() => go(i)} aria-current={i === active ? 'step' : undefined}>
                <span className="sr-only">
                  Go to chapter {i + 1}: {c.label}
                </span>
                <span className="clock__dot mono" aria-hidden="true">
                  {pad(c.hour)}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <a className="clock__skip mono" href="#demo" onClick={(e) => (e.preventDefault(), scrollToY('#demo'))}>
          Skip the story
        </a>
      </nav>
    </aside>
  )
}
