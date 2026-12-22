import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Page } from '../components/layout/Page'
import { PageHero } from '../components/layout/PageHero'
import { NextUp, SectionHead } from '../components/ui/Bits'
import { useFx } from '../lib/fx'
import { gsap } from '../lib/motion'
import { lockScroll } from '../lib/scroll'
import { photoSrcSet } from '../data/images'
import { GALLERY, PUNE } from '../data/site'

const two = (n: number) => String(n).padStart(2, '0')

/* ---- the drag field ---- */
const COLS = 4
const ROWS = 3
const GAP = 16
const RATIO = 1.5
/** Wraps v into [-max/2, max/2). */
const wrap = (v: number, max: number) => ((((v + max / 2) % max) + max) % max) - max / 2
/** One tile per cell, in gallery order. x and y are where it starts, in cells from the centre; odd rows sit half a cell over. */
const TILES = Array.from({ length: COLS * ROWS }, (_, i) => {
  const row = Math.floor(i / COLS)
  return { photo: i % GALLERY.length, row, x: wrap((i % COLS) + (row % 2) / 2, COLS), y: wrap(row, ROWS) }
})
/** Matches size() below: a third of the field's width, or what it takes to fill its height. */
const TILE_SIZES = '(min-width: 768px) max(31vw, 52vh), 46vh'

/* ---- the grid: rows of three, plus a row of two at the top (and one at the end) when a photo would be left over ---- */
const REST = GALLERY.length % 3
const isWide = (i: number) => (REST > 0 && i < 2) || (REST === 1 && i >= GALLERY.length - 2)
const FIRST_ROW = REST > 0 ? 2 : 3
const GRID_SIZES = '(min-width: 1024px) 31vw, (min-width: 700px) 46vw, 92vw'
const WIDE_SIZES = '(min-width: 700px) 46vw, 92vw'

export default function Gallery() {
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<number | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useFx(ref, (root, reduced) => {
    // An endless contact sheet: drag (or use arrow keys) and the frames wrap in every direction.
    const field = root.querySelector<HTMLElement>('.dragfield')!
    const tiles = Array.from(field.querySelectorAll<HTMLElement>('.dragfield__tile'))
    let cw = 0, ch = 0, x = 0, y = 0, tx = 0, ty = 0, vx = reduced ? 0 : -0.35, vy = reduced ? 0 : -0.12
    let drag = false, lx = 0, ly = 0, moved = 0, on = true
    const size = () => {
      // A tile wraps when it is a full cell outside the field, so the sheet has to be one cell wider
      // and one cell taller than the field. Any smaller, and a blank strip opens along an edge.
      const tw = Math.max(240, field.clientWidth / (COLS - 1) - GAP, (field.clientHeight / (ROWS - 1) - GAP) * RATIO)
      cw = tw + GAP
      ch = tw / RATIO + GAP
      field.style.setProperty('--tile', `${tw}px`)
    }
    const render = () => {
      if (!on) return
      if (!drag) { tx += vx; ty += vy }
      x += (tx - x) * 0.09
      y += (ty - y) * 0.09
      const W = cw * COLS, H = ch * ROWS
      tiles.forEach((t, i) => {
        // From the centre of the field, like the CSS that places the tiles before this script runs.
        const px = wrap(TILES[i].x * cw + x, W) - (cw - GAP) / 2
        const py = wrap(TILES[i].y * ch + y, H) - (ch - GAP) / 2
        t.style.transform = `translate3d(${px}px, ${py}px, 0)`
      })
    }
    const down = (e: PointerEvent) => { drag = true; moved = 0; lx = e.clientX; ly = e.clientY; field.setPointerCapture(e.pointerId); field.classList.add('is-drag') }
    const move = (e: PointerEvent) => {
      if (!drag) return
      const dx = e.clientX - lx, dy = e.clientY - ly
      tx += dx * 1.4; ty += dy * 1.4; moved += Math.abs(dx) + Math.abs(dy)
      vx = gsap.utils.clamp(-1.2, 1.2, dx * 0.05) || vx; vy = gsap.utils.clamp(-1.2, 1.2, dy * 0.05) || vy
      lx = e.clientX; ly = e.clientY
    }
    const stop = () => {
      drag = false
      field.classList.remove('is-drag')
      if (reduced) { vx = 0; vy = 0 }
    }
    // pointercancel goes to stop, not here: on phones it means the swipe became a page scroll, which must not count as a tap.
    const up = (e: PointerEvent) => {
      stop()
      if (moved < 6) {
        const tile = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('.dragfield__tile')
        if (tile) setOpen(Number(tile.dataset.i))
      }
    }
    const key = (e: KeyboardEvent) => {
      const step = 140
      if (e.key === 'ArrowLeft') tx += step
      else if (e.key === 'ArrowRight') tx -= step
      else if (e.key === 'ArrowUp') ty += step
      else if (e.key === 'ArrowDown') ty -= step
      else return
      e.preventDefault()
    }
    size()
    render()
    const ro = new ResizeObserver(size)
    ro.observe(field)
    const io = new IntersectionObserver(([en]) => (on = en.isIntersecting))
    io.observe(field)
    field.addEventListener('pointerdown', down)
    field.addEventListener('pointermove', move)
    field.addEventListener('pointerup', up)
    field.addEventListener('pointercancel', stop)
    field.addEventListener('keydown', key)
    gsap.ticker.add(render)
    return () => {
      ro.disconnect(); io.disconnect(); gsap.ticker.remove(render)
      field.removeEventListener('pointerdown', down); field.removeEventListener('pointermove', move)
      field.removeEventListener('pointerup', up); field.removeEventListener('pointercancel', stop); field.removeEventListener('keydown', key)
    }
  })

  const close = useCallback(() => setOpen(null), [])
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open !== null && !d.open) { d.showModal(); lockScroll(true) }
    if (open === null && d.open) { d.close(); lockScroll(false) }
  }, [open])
  useEffect(() => () => lockScroll(false), [])
  useEffect(() => {
    if (open === null) return
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setOpen((o) => ((o ?? 0) + 1) % GALLERY.length)
      if (e.key === 'ArrowLeft') setOpen((o) => ((o ?? 0) - 1 + GALLERY.length) % GALLERY.length)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])
  const cur = open !== null ? GALLERY[open] : null

  return (
    <Page theme="ink">
      <div ref={ref}>
        <PageHero theme="ink" title={'*Gallery*'} lead={`${GALLERY.length} photos from ${PUNE.name} at ${PUNE.shortWhere}. Drag the field to explore, or scroll for every frame with captions.`} />
        <section className="theme-ink dragsec" data-theme="ink">
          <div className="wrap">
            <div className="dragfield" tabIndex={0} role="group" aria-label="An interactive field of photos from the list below. Drag, or use the arrow keys, to move around it." data-cursor="Drag" data-lenis-prevent>
              {TILES.map((t, i) => {
                const p = GALLERY[t.photo]
                return (
                  <div key={i} className="dragfield__tile" data-i={t.photo} style={{ '--x': t.x, '--y': t.y } as CSSProperties}>
                    <img src={p.src} srcSet={photoSrcSet(p.src)} sizes={TILE_SIZES} width={p.width} height={p.height} alt="" draggable={false} loading={t.row === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : undefined} decoding="async" />
                    <span className="mono dragfield__cap">{two(t.photo + 1)} · {p.caption}</span>
                  </div>
                )
              })}
              <span className="dragfield__hint mono" aria-hidden="true">Drag · Click a frame</span>
            </div>
          </div>
        </section>
        <section className="section theme-paper" data-theme="paper">
          <div className="wrap">
            <SectionHead n="01" kicker={`${GALLERY.length} photos · ${PUNE.shortWhere}`} title="Every *frame*" intro={`Shot across both days at ${PUNE.shortWhere}. Select any photo to see it larger.`} />
            <ul className={`grid-photos ${GALLERY.length % 2 ? 'grid-photos--odd' : ''}`}>
              {GALLERY.map((p, i) => (
                <li key={p.file} className={`gp ${isWide(i) ? 'gp--wide' : ''}`}>
                  <button type="button" onClick={() => setOpen(i)} data-cursor="Open" aria-label={`Open photo: ${p.caption}`}>
                    <span className="frame" data-fx="img">
                      <img src={p.src} srcSet={photoSrcSet(p.src)} sizes={isWide(i) ? WIDE_SIZES : GRID_SIZES} alt={p.alt} width={p.width} height={p.height} loading={i < FIRST_ROW ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : undefined} decoding="async" />
                    </span>
                  </button>
                  <p className="frame__cap mono"><span>{p.caption}</span><span className="faint">{p.meta}</span></p>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <NextUp to={PUNE.path} kicker="Recap" title={PUNE.name} meta="Schedule, facts and certificates" />
        <NextUp />
      </div>
      <dialog ref={dialog} className="lightbox" onClose={close} onClick={(e) => e.target === dialog.current && close()} aria-label="Photo viewer">
        {cur && (
          <figure>
            <img key={cur.file} src={cur.src} srcSet={photoSrcSet(cur.src)} sizes="min(96vw, 126vh)" alt={cur.alt} width={cur.width} height={cur.height} decoding="async" />
            <figcaption className="mono">
              <span>{two((open ?? 0) + 1)} / {GALLERY.length} · {cur.caption} · {cur.meta}</span>
              <span className="lightbox__nav">
                <button type="button" onClick={() => setOpen(((open ?? 0) - 1 + GALLERY.length) % GALLERY.length)}>← Prev</button>
                <button type="button" onClick={() => setOpen(((open ?? 0) + 1) % GALLERY.length)}>Next →</button>
                <button type="button" onClick={close}>Close ✕</button>
              </span>
            </figcaption>
          </figure>
        )}
      </dialog>
    </Page>
  )
}
