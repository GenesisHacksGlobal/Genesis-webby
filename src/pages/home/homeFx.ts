import { gsap, ScrollTrigger, SplitText, isFinePointer } from '../../lib/motion'
import { photoSrcSet } from '../../data/images'
import { createPress, type Press, type PressPanel } from './novelPress'
import { heroParticles } from './heroParticles'
import { playIntro } from '../../lib/fx'
import { scrollToY } from '../../lib/scroll'
import { whenRevealed } from '../../lib/transition'
import { END, MAP_R, START, THROUGH, VIEWS, type CamState } from './angleViews'
import type { AngleScene } from './angleScene'
import { onStage, pixelRatio, whenNear } from './stage'

type Cleanup = () => void

/**
 * True when WebGL would run on the processor (no graphics chip, or a blocked driver) or the machine
 * has four cores or fewer: there the 3D scenes freeze the page. Tested once per page load.
 */
let weak: boolean | undefined
function weakGpu() {
  return (weak ??= testGpu())
}
function testGpu() {
  const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true })
  if (!gl) return true
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render|mesa offscreen/i.test(name) || (navigator.hardwareConcurrency || 8) <= 4
}

/**
 * Lite homepage: phones, reduced motion and weak graphics skip the heavy parts, meaning the WebGL
 * scenes and their pinned scroll runways, and get the same chapters as static, readable sections.
 * For testing, `?fx=full` or `?fx=lite` in the URL picks the mode; reduced motion still wins.
 */
export function isLite(reduced: boolean) {
  if (reduced) return true
  const forced = new URLSearchParams(window.location.search).get('fx')
  if (forced === 'full' || forced === 'lite') return forced === 'lite'
  return window.matchMedia('(max-width: 767px)').matches || weakGpu()
}

/** Run `fn` when the browser is idle (or soon), so heavy setup stays out of the first paint. */
const idle = (fn: () => void) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 1500 })
  else setTimeout(fn, 400)
}
const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T
const $$ = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => Array.from(root.querySelectorAll(sel)) as T[]


/**
 * The 3D mark lives in its own chunk (three.js is heavy), so the hero paints first and the
 * object arrives a beat later. If WebGL or the chunk fails, the 2D square field stands in.
 */
function lazyHeroField(sec: HTMLElement, canvas: HTMLCanvasElement, reduced: boolean, covered: () => boolean) {
  let inner: { start: () => void; setScatter: (v: number) => void; destroy: () => void } | null = null
  let dead = false
  let started = false
  let scatter = 0
  const fallback = () => {
    if (dead || inner) return
    inner = heroParticles(sec, canvas, reduced, covered)
    if (started) inner.start()
  }
  // In view on load, the hero starts right after the first paint; further down it waits its turn.
  const cancelNear = whenNear(sec, () => idle(() => !dead && build()))
  const build = () =>
    import('./heroScene')
      .then((m) => {
        if (dead) return
        inner = m.heroScene(sec, canvas, reduced, covered)
        if (!inner) return fallback()
        sec.classList.add('has-3d')
        if (started) inner.start()
        inner.setScatter(scatter)
      })
      .catch(fallback)
  return {
    start: () => {
      started = true
      inner?.start()
    },
    setScatter: (v: number) => {
      scatter = v
      inner?.setScatter(v)
    },
    destroy: () => {
      cancelNear()
      dead = true
      inner?.destroy()
    },
  }
}

/* ------------------------------------------------------------------ hero */
function hero(root: HTMLElement, reduced: boolean, lite: boolean): Cleanup | void {
  const sec = $(root, '.hero')
  const title = $(sec, '.hero__title')
  const chars = $$(title, '.ch')
  const ring = $<SVGEllipseElement>(sec, '.hero__ring ellipse')
  // The stroke does not scale with the SVG, so its dash is measured in screen pixels: Ramanujan's
  // ellipse perimeter from the size on screen. The dash is removed once drawn, so a resize cannot open it.
  const box = ring.getBoundingClientRect()
  const [ra, rb] = [box.width / 2, box.height / 2]
  const len = Math.ceil(Math.PI * (3 * (ra + rb) - Math.sqrt((3 * ra + rb) * (ra + 3 * rb)))) + 4
  // Once the ink disc has closed over the hero (see below), the object behind it stops drawing.
  let scroll: gsap.core.Timeline | null = null
  const field = lite
    ? { start: () => {}, setScatter: () => {}, destroy: () => {} }
    : lazyHeroField(sec, $<HTMLCanvasElement>(sec, '.hero__field'), reduced, () => (scroll?.progress() ?? 0) > 0.9)
  sec.classList.toggle('hero--lite', lite)
  if (reduced) {
    return field.destroy
  }

  const stop = () => field.destroy()

  // Intro: the 3-hour grid drops in, letters rise through their line masks, the ring is drawn round "zero".
  const intro = gsap.timeline({ paused: true })
  intro
    .from($$(sec, '.hero__hour'), { scaleY: 0, transformOrigin: '50% 0%', duration: 1.6, stagger: 0.03, ease: 'expo.inOut' }, 0)
    .from(chars, { yPercent: 118, duration: 1.25, stagger: 0.028, ease: 'expo.out' }, 0.1)
    .from($(sec, '.hero__zero em'), { yPercent: 118, duration: 1.25, ease: 'expo.out' }, 0.55)
    .fromTo(ring, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.3, ease: 'power3.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }, 0.9)
    .from($$(sec, '.hero__fade'), { y: 24, opacity: 0, duration: 1, stagger: 0.08, ease: 'expo.out' }, 0.75)
  playIntro(intro)
  whenRevealed().then(() => field.start())

  // Phones: no pinned runway, the hero simply scrolls away.
  if (lite) return stop

  // Scroll: the pinned headline thins out and drifts apart while an ink disc grows out of "zero"
  // until it swallows the screen. The next chapter is already ink underneath: a match cut.
  const disc = $(sec, '.hero__disc')
  const zero = $(sec, '.hero__zero')
  const placeDisc = () => {
    const hr = sec.getBoundingClientRect()
    const zr = zero.getBoundingClientRect()
    const cx = zr.left + zr.width / 2 - hr.left
    const cy = zr.top + zr.height / 2 - hr.top
    gsap.set(disc, { left: cx, top: cy })
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(hr.width - cx, cy), Math.hypot(cx, hr.height - cy), Math.hypot(hr.width - cx, hr.height - cy))
    return (far * 2.05) / 100
  }
  scroll = gsap.timeline({
    scrollTrigger: {
      trigger: sec, start: 'top top', end: '+=110%', pin: true, scrub: 0.6, invalidateOnRefresh: true,
      // The disc is ink: tell the header once it covers the bar.
      onUpdate: (self) => {
        if (self.progress > 0.86) sec.dataset.header = 'dark'
        else delete sec.dataset.header
        field.setScatter(Math.min(1, self.progress * 1.6))
      },
    },
  })
  scroll
    .to(title, { '--base-w': 230, duration: 0.6, ease: 'none' }, 0)
    .to($$(sec, '.hero__line')[0], { xPercent: -14, duration: 1, ease: 'none' }, 0)
    .to($$(sec, '.hero__line')[1], { xPercent: 10, duration: 1, ease: 'none' }, 0)
    .to($$(sec, '.hero__line')[2], { xPercent: -4, duration: 1, ease: 'none' }, 0)
    .to($(sec, '.hero__ring'), { rotate: 200, scale: 1.4, duration: 1, ease: 'none' }, 0)
    .to($(sec, '.hero__foot'), { opacity: 0, y: -40, duration: 0.25, ease: 'none' }, 0)
    .set($(sec, '.hero__foot'), { pointerEvents: 'none' }, 0.25)
    .to($(sec, '.hero__hours'), { yPercent: -30, opacity: 0.2, duration: 1, ease: 'none' }, 0)
    .fromTo(disc, { scale: 0 }, { scale: () => placeDisc(), duration: 0.5, ease: 'power2.in' }, 0.38)
    // The screen is never just ink: the next chapter is named on the disc as it closes.
    .fromTo($(sec, '.hero__cut'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.14, ease: 'none' }, 0.84)

  // The faded buttons stay in the page for screen readers and Tab, so focusing one brings the hero back.
  $(sec, '.hero__foot').addEventListener('focusin', () => (scroll?.progress() ?? 0) > 0.1 && scrollToY(0))

  // Pointer: each letter near the cursor thins and widens, like the type is breathing.
  if (!isFinePointer()) return stop
  let px = -9999
  let py = -9999
  let raf = 0
  const update = () => {
    raf = 0
    for (const ch of chars) {
      const r = ch.getBoundingClientRect()
      const d = Math.hypot(r.left + r.width / 2 - px, r.top + r.height / 2 - py)
      const k = Math.max(0, 1 - d / 300)
      ch.style.setProperty('--pw', (k * k * (3 - 2 * k)).toFixed(3))
    }
  }
  const move = (e: PointerEvent) => {
    px = e.clientX
    py = e.clientY
    if (!raf) raf = requestAnimationFrame(update)
  }
  const leave = () => {
    px = py = -9999
    if (!raf) raf = requestAnimationFrame(update)
  }
  sec.addEventListener('pointermove', move)
  sec.addEventListener('pointerleave', leave)
  return () => {
    sec.removeEventListener('pointermove', move)
    sec.removeEventListener('pointerleave', leave)
    cancelAnimationFrame(raf)
    stop()
  }
}

/* ------------------------------------------------------------- manifesto */
/**
 * Three words: the words are hidden in one WebGL sculpture of engraving strokes (angleScene.ts),
 * each readable from one camera angle only. The section pins and scrolling flies the camera from a
 * far, noisy view to each word's angle in turn (diving through the middle on the way to Daring,
 * whipping across to Fast), then pulls back. Moving the pointer nudges the camera, and the word
 * shakes apart and springs back into register. The DOM keeps a plan of where the camera stands,
 * an alignment meter, and the caption of the word in view.
 */
function manifesto(root: HTMLElement, lite: boolean): Cleanup | void {
  if (lite) return
  const sec = $(root, '.mani')
  const canvas = $<HTMLCanvasElement>(sec, '.mani__gl')
  sec.classList.add('mani--live')
  const items = $$(sec, '.mani__item')
  const intro = $(sec, '.mani__intro')
  const outro = $(sec, '.mani__outro')
  const vp = $(sec, '.mani__vp')
  const pct = $(sec, '.mani__pct')
  const bar = $(sec, '.mani__bar i')
  const camDot = $<SVGCircleElement>(sec, '.mani__map-cam')
  const ray = $<SVGLineElement>(sec, '.mani__map-ray')
  const ticks = $$(sec, '.mani__map-vp')

  const cam: CamState = { ...START }
  const pre = { az: -36 }
  const ui = { intro: 1, outro: 0 }
  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: { trigger: sec, start: 'top top', end: () => `+=${window.innerHeight * 3.6}`, pin: true, scrub: 1, invalidateOnRefresh: true },
  })
  tl.to(ui, { intro: 0, duration: 0.7, ease: 'none' }, 0.35)
    .to(cam, { ...VIEWS[0], duration: 2.1, ease: 'power3.inOut' }, 0.35)
    .to({}, { duration: 0.9 })
    .to(cam, { ...THROUGH, duration: 0.95, ease: 'power2.in' })
    .to(cam, { ...VIEWS[1], duration: 1.15, ease: 'power3.out' })
    .to({}, { duration: 0.9 })
    .to(cam, { ...VIEWS[2], duration: 0.9, ease: 'expo.inOut' })
    .to({}, { duration: 0.9 })
    .to(cam, { ...END, duration: 1.6, ease: 'power2.inOut' })
    .to(ui, { outro: 1, duration: 0.7, ease: 'none' }, '-=0.8')
    .to({}, { duration: 0.45 })
  // The sculpture already turns as the section rises into view.
  gsap.fromTo(pre, { az: -36 }, { az: 0, ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'top top', scrub: true } })

  // The pointer jogs the camera; a spring brings it back to the exact angle.
  const jog = { x: 0, y: 0, vx: 0, vy: 0 }
  let lx = -1
  let ly = -1
  const onMove = (e: PointerEvent) => {
    if (lx >= 0) {
      jog.vx += (e.clientX - lx) * 0.012
      jog.vy += (e.clientY - ly) * 0.01
    }
    lx = e.clientX
    ly = e.clientY
  }
  const onLeave = () => {
    lx = -1
    ly = -1
  }
  if (isFinePointer()) {
    sec.addEventListener('pointermove', onMove, { passive: true })
    sec.addEventListener('pointerleave', onLeave)
  }

  let scene: AngleScene | null = null
  let dead = false
  let lastPct = -1
  let lastVp = ''
  const smooth = (a: number, b: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const tick = () => {
    jog.vx = (jog.vx - jog.x * 0.09) * 0.84
    jog.vy = (jog.vy - jog.y * 0.09) * 0.84
    jog.x = Math.max(-3, Math.min(3, jog.x + jog.vx))
    jog.y = Math.max(-3, Math.min(3, jog.y + jog.vy))
    const s = { az: cam.az + pre.az + jog.x, el: cam.el + jog.y, r: cam.r }
    intro.style.opacity = String(ui.intro)
    outro.style.opacity = String(ui.outro)
    outro.style.transform = `translate(-50%, ${-50 + (1 - ui.outro) * 10}%)`
    const a = (s.az * Math.PI) / 180
    const k = 80 / MAP_R
    const x = (Math.sin(a) * Math.cos((s.el * Math.PI) / 180) * s.r * k).toFixed(1)
    const y = (Math.cos(a) * Math.cos((s.el * Math.PI) / 180) * s.r * k).toFixed(1)
    camDot.setAttribute('cx', x)
    camDot.setAttribute('cy', y)
    ray.setAttribute('x1', x)
    ray.setAttribute('y1', y)
    if (!scene) return
    const out = scene.frame(s, ui.outro)
    items.forEach((el, i) => (el.style.opacity = String(smooth(0.86, 0.985, out.act[i]))))
    const p = Math.round(out.align * 100)
    if (p !== lastPct) {
      lastPct = p
      pct.textContent = `${p}%`
      bar.style.transform = `scaleX(${out.align})`
    }
    const label = out.align > 0.82 ? `0${out.nearest + 1}` : '—'
    if (label !== lastVp) {
      lastVp = label
      vp.textContent = label
      ticks.forEach((t, i) => t.classList.toggle('is-on', label !== '—' && i === out.nearest))
    }
  }
  const leaveStage = onStage(sec, tick)

  // three.js arrives in its own chunk. Without WebGL the section falls back to plain type.
  const fail = () => {
    if (dead) return
    tl.scrollTrigger?.kill(true)
    tl.kill()
    sec.classList.remove('mani--live')
    ScrollTrigger.refresh()
  }
  // Built when its chapter is a viewport away, which is a third of the way through the hero's pin:
  // it costs nothing on load, and is ready by the time the hero hands over.
  const cancelNear = whenNear(sec, () =>
    import('./angleScene')
    .then((m) => m.angleScene(canvas, (bottoms) => items.forEach((el, i) => el.style.setProperty('--top', `${((bottoms[i] ?? 0.66) + 0.04) * 100}%`))))
    .then((s) => {
      if (dead) return s?.destroy()
      if (!s) return fail()
      scene = s
    })
    .catch(fail),
  )

  return () => {
    cancelNear()
    dead = true
    leaveStage()
    sec.removeEventListener('pointermove', onMove)
    sec.removeEventListener('pointerleave', onLeave)
    scene?.destroy()
    scene = null
  }
}

/* ------------------------------------------- the novel: four engraved plates */
/**
 * Digits flicker like a split-flap board, then settle on the real time. It runs in real time
 * (not scrubbed), so stopping the scroll mid-flicker can never leave an impossible time on screen.
 */
function scrambleOnce(el: HTMLElement, ms = 520) {
  const final = el.dataset.final || (el.dataset.final = el.textContent || '')
  const start = performance.now()
  const tick = () => {
    const p = Math.min(1, (performance.now() - start) / ms)
    const k = Math.floor(final.length * p)
    el.textContent = final
      .split('')
      .map((c, i) => (i < k || !/[0-9]/.test(c) ? c : String(Math.floor(Math.random() * 10))))
      .join('')
    if (p < 1) requestAnimationFrame(tick)
    else el.textContent = final
  }
  tick()
}

/**
 * The colour photo under a panel, fetched on the first press and not before. The markup's `src` is
 * parked in `data-src` until then, because browsers differ on whether a clipped image counts as lazy.
 */
function heldPhoto(img: HTMLImageElement) {
  const src = img.dataset.src || img.getAttribute('src') || ''
  if (!img.dataset.src) {
    img.dataset.src = src
    img.removeAttribute('src')
  }
  let load: Promise<void> | null = null
  /** The width it is drawn at: `object-fit: cover` can make a photo wider than its box. */
  const width = () => Math.ceil(Math.max(img.clientWidth, img.clientHeight * 1.5))
  return {
    /** The smallest copy the press can print at this size: 960 px, or the original for the widest panels. */
    copy: () => (width() * pixelRatio() <= 1100 ? /(\S+) 960w/.exec(photoSrcSet(src) || '')?.[1] : undefined) ?? src,
    load: () =>
      (load ??= (() => {
        // Browsers never fetch a lazy image that is clipped away, and this one is until it develops.
        img.loading = 'eager'
        img.sizes = `${width()}px`
        img.srcset = photoSrcSet(src) || ''
        img.src = src
        return img.decode().catch(() => undefined)
      })()),
  }
}

function novel(root: HTMLElement, lite: boolean, reduced: boolean): Cleanup | void {
  const sec = $(root, '.novel')
  const stage = $(sec, '.novel__stage')
  const cleanups: Cleanup[] = []
  const pages = $$(sec, '.npage')
  const panelEls = $$(sec, '.npanel')

  // The press: one WebGL layer prints every panel. Off in lite mode or without WebGL.
  let press: Press | null = null
  const photos = new Map(panelEls.map((el) => [el, heldPhoto($<HTMLImageElement>(el, '.npanel__photo'))]))
  if (!lite) {
    const canvas = $<HTMLCanvasElement>(sec, '.novel__press')
    const states: PressPanel[] = panelEls.map((el, i) => {
      const ink = $<HTMLImageElement>(el, '.npanel__ink')
      const pos = (ink.style.objectPosition || '50% 50%').split(' ').map((v) => parseFloat(v) / 100)
      const inset = el.classList.contains('npanel--b') && !!el.closest('.npage--night')
      return {
        el, frame: $(el, '.npanel__frame'), page: el.closest('.npage') as HTMLElement,
        ink: ink.src, photo: () => photos.get(el)!.copy(), pos: [pos[0] ?? 0.5, pos[1] ?? 0.5],
        border: inset ? 7 : 4, shadow: inset, seed: i * 7.31 + 1.7,
        rule: 0, print: 0, blur: 0, dev: 0, dx: 0.5, dy: 0.5, tx: 0.5, ty: 0.5,
        inkTex: null, photoTex: null, imgW: 0, imgH: 0, photoLoad: null,
      }
    })
    press = createPress(sec, canvas, states, () => {
      // The panels' own images take over.
      press = null
      sec.classList.remove('novel--press')
    })
    if (press) {
      sec.classList.add('novel--press')
      const pr = press
      cleanups.push(() => pr.destroy())
    }
  }

  // Hold and move: the photograph develops under a red safelight where you press, the patch
  // follows your pointer, and holding on develops the whole frame. HOLD toggles it for keyboards.
  $$(sec, '[data-hold]').forEach((panel) => {
    const frame = $(panel, '.npanel__frame')
    const btn = panel.querySelector<HTMLButtonElement>('.nhold')
    const st = press?.panels.find((p) => p.el === panel)
    let locked = false
    let holding = false
    // Developed, or waiting for its photo to arrive.
    let wanted = false
    let grow: gsap.core.Tween | null = null
    const at = (e: PointerEvent) => {
      const r = frame.getBoundingClientRect()
      return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const
    }
    const open = (x: number, y: number, full = false) => {
      wanted = true
      if (st) {
        st.tx = x
        st.ty = y
        if (!holding) {
          st.dx = x
          st.dy = y
        }
      }
      const held = photos.get(panel)
      const arrives = st && press ? press.loadPhoto(st) : (held?.load() ?? Promise.resolve())
      arrives.then(() => wanted && develop(x, y, full))
    }
    const develop = (x: number, y: number, full: boolean) => {
      panel.classList.add('is-developed')
      if (st && press) {
        gsap.to(st, { dev: full ? 2.2 : 0.3, duration: full ? 1.5 : 0.6, ease: full ? 'power2.inOut' : 'power3.out', overwrite: 'auto' })
        grow?.kill()
        if (!full) grow = gsap.delayedCall(1.3, () => holding && gsap.to(st, { dev: 2.2, duration: 1.8, ease: 'power2.inOut', overwrite: 'auto' }))
        return
      }
      frame.style.setProperty('--x', `${x * 100}%`)
      frame.style.setProperty('--y', `${y * 100}%`)
      gsap.to(frame, { '--r': '150%', duration: reduced ? 0 : 1.1, ease: 'power3.inOut', overwrite: 'auto' })
    }
    const close = (e?: Event) => {
      window.clearTimeout(pressTimer)
      if (touch) {
        touch = false
        if (!holding) {
          if (e?.type === 'pointerup') toggle()
          return
        }
      }
      holding = false
      grow?.kill()
      if (locked) return
      wanted = false
      panel.classList.remove('is-developed')
      if (st && press) gsap.to(st, { dev: 0, duration: 0.8, ease: 'power3.inOut', overwrite: 'auto' })
      else gsap.to(frame, { '--r': '0%', duration: reduced ? 0 : 0.7, ease: 'power3.out', overwrite: 'auto' })
    }
    // Touch: a tap toggles the developed photo; pressing and holding shows it until you let go.
    let pressTimer = 0
    let touch = false
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('.nhold, a, button')) return
      touch = e.pointerType !== 'mouse'
      const [x, y] = at(e)
      const hold = () => {
        open(x, y)
        holding = true
      }
      if (touch) pressTimer = window.setTimeout(hold, 260)
      else hold()
    }
    // A long press on an image would otherwise open the phone's image menu.
    const menu = (e: Event) => touch && e.preventDefault()
    const move = (e: PointerEvent) => {
      if (!holding || !st) return
      const [x, y] = at(e)
      st.tx = x
      st.ty = y
    }
    const toggle = () => {
      locked = !locked
      btn?.setAttribute('aria-pressed', String(locked))
      if (locked) open(0.5, 0.5, true)
      else close()
    }
    panel.addEventListener('pointerdown', down)
    panel.addEventListener('pointermove', move)
    panel.addEventListener('contextmenu', menu)
    ;['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => panel.addEventListener(ev, close))
    btn?.addEventListener('click', toggle)
    cleanups.push(() => {
      window.clearTimeout(pressTimer)
      panel.removeEventListener('pointerdown', down)
      panel.removeEventListener('pointermove', move)
      panel.removeEventListener('contextmenu', menu)
      ;['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => panel.removeEventListener(ev, close))
      btn?.removeEventListener('click', toggle)
    })
  })
  if (lite) return () => cleanups.forEach((c) => c())

  sec.classList.add('novel--live')
  const plateNo = $(sec, '.novel__plate b')
  const title = $(sec, '.ntitle')
  const canvas = $(sec, '.novel__press')
  const len = () => window.innerHeight * (pages.length * 1.6 + 0.7)
  // Waiting plates are transparent, not hidden: their text stays readable to screen readers and find-in-page.
  gsap.set(pages, { opacity: 0, pointerEvents: 'none' })

  // Pin at the top, but start the title card while the chapter is still rising into view.
  ScrollTrigger.create({ trigger: sec, start: 'top top', end: () => `+=${len()}`, pin: true, invalidateOnRefresh: true })
  const marks: number[] = []
  const tl = gsap.timeline({
    defaults: { ease: 'power2.out' },
    scrollTrigger: { trigger: sec, start: 'top 65%', end: () => `+=${len() + window.innerHeight * 0.65}`, scrub: 0.8, invalidateOnRefresh: true },
  })
  tl.eventCallback('onUpdate', () => {
    const t = tl.time()
    let i = 0
    marks.forEach((m, k) => t >= m - 0.01 && (i = k))
    plateNo.textContent = String(i + 1).padStart(2, '0')
  })
  const splits: SplitText[] = []
  const chars = (el: HTMLElement) => {
    const sp = SplitText.create(el, { type: 'chars,words', aria: 'auto' })
    splits.push(sp)
    return sp.chars
  }
  cleanups.push(() => splits.forEach((sp) => sp.revert()))
  // Where an ink splash starts: a point in canvas coordinates, measured on refresh.
  const pointOf = (el: HTMLElement) => () => {
    const c = canvas.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { x: r.left - c.left + r.width / 2, y: r.top - c.top + r.height / 2 }
  }
  const splashTo = (from: number, to: number, origin: () => { x: number; y: number }, duration: number, ease: string, position: number) => {
    if (!press) return
    tl.fromTo(
      press.splash,
      { v: from, x: () => origin().x, y: () => origin().y },
      { v: to, x: () => origin().x, y: () => origin().y, duration, ease, immediateRender: false },
      position,
    )
  }

  // Title card, like the opening of a printed graphic novel.
  tl.from(chars($(title, '.ntitle__main')), { yPercent: 110, opacity: 0, rotate: 8, duration: 0.6, stagger: 0.03, ease: 'expo.out' }, 0)
    .from($$(title, '.ntitle__kicker, .ntitle__sub'), { opacity: 0, y: 16, duration: 0.4, stagger: 0.1 }, 0.25)
    .to({}, { duration: 0.6 })
  let swapAt = tl.duration()
  if (press) {
    splashTo(0, 1, pointOf(stage), 0.7, 'power2.in', swapAt)
    tl.set(title, { opacity: 0 }, swapAt + 0.7)
    splashTo(1, 2, pointOf(stage), 0.85, 'power2.out', swapAt + 0.7)
    swapAt += 0.7
  } else {
    tl.to(title, { opacity: 0, yPercent: -12, duration: 0.5 }, swapAt)
    swapAt += 0.4
  }

  const wipes = $$(sec, '.nwipe')
  gsap.set(wipes, { x: 0, xPercent: -101 })
  pages.forEach((pg, i) => {
    const at = swapAt + 0.25
    marks.push(swapAt)
    const grid = $(pg, '.npage__grid')
    const head = $(pg, '.npage__head')
    const frames = $$(pg, '.npanel__frame')
    const caps = $$(pg, '.ncap')
    const hold = pg.querySelector<HTMLElement>('.nhold')
    const nend = pg.querySelector<HTMLElement>('.nend')
    const focus = pg.querySelector<HTMLElement>('.npanel.is-focus')
    const ps = press ? press.panels.filter((p) => p.page === pg) : []
    tl.set(pg, { opacity: 1, pointerEvents: 'auto' }, swapAt)

    // The time stamp flickers into place; the title letters drop in.
    const stamp = $(pg, '.npage__time')
    tl.call(() => scrambleOnce(stamp), [], at)
      .from(chars($(pg, '.npage__title')), { yPercent: 120, skewY: 10, opacity: 0, duration: 0.5, stagger: 0.025, ease: 'expo.out' }, at)
    if (press) {
      // Ruled, then printed: borders run clockwise, then the ink soaks in, panel after panel.
      tl.fromTo(ps, { rule: 0 }, { rule: 1, duration: 0.55, stagger: 0.16, ease: 'power1.inOut' }, at + 0.05)
        .fromTo(ps, { print: 0 }, { print: 1, duration: 1.5, stagger: 0.3, ease: 'power1.inOut' }, at + 0.4)
    } else {
      tl.fromTo($$(pg, '.npanel'), { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, stagger: 0.28, ease: 'power3.inOut' }, at + 0.1)
    }
    tl.fromTo(frames, { scale: 1.22 }, { scale: 1.02, duration: 2.0, stagger: 0.25, ease: 'none' }, at + 0.35)
    if (nend) tl.fromTo(nend, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.8, ease: 'power3.inOut' }, at + 1.1)
    // Captions: the box is drawn, then the narration types itself out.
    caps.forEach((cap, k) => {
      const c0 = at + 1.0 + k * 0.5
      tl.fromTo(cap, { opacity: 0, clipPath: 'inset(-10% 104% -16% -6%)' }, { opacity: 1, clipPath: 'inset(-10% -8% -16% -6%)', duration: 0.22, ease: 'power2.out' }, c0)
        .from(chars(cap), { opacity: 0, duration: 0.01, stagger: 0.012, ease: 'none' }, c0 + 0.12)
    })
    if (hold) tl.fromTo(hold, { autoAlpha: 0, scale: 0 }, { autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(2.6)' }, at + 1.4)
    tl.to({}, { duration: 0.45 })
    // A slow camera drift across the whole plate, so the page never sits dead still.
    tl.fromTo(grid, { xPercent: -1.2, yPercent: 0.8 }, { xPercent: 1.2, yPercent: -0.8, duration: tl.duration() - at, ease: 'none' }, at)
    if (i === pages.length - 1 || !focus) return

    // Camera: push into the focus panel (with a zoom blur), then an ink splash cuts to the next plate.
    const t2 = tl.duration()
    tl.to(grid, { scale: 2.1, transformOrigin: () => `${focus.offsetLeft + focus.offsetWidth / 2}px ${focus.offsetTop + focus.offsetHeight / 2}px`, duration: 1.2, ease: 'power2.in' }, t2)
      .to([head, ...caps], { opacity: 0, duration: 0.35 }, t2)
    if (hold) tl.to(hold, { autoAlpha: 0, duration: 0.35 }, t2)
    if (press) {
      const fs = ps.find((p) => p.el === focus)
      if (fs) tl.fromTo(fs, { blur: 0 }, { blur: 1, duration: 1.2, ease: 'power2.in' }, t2)
      splashTo(0, 1, pointOf(focus), 0.6, 'power2.in', t2 + 0.7)
      tl.set(pg, { opacity: 0, pointerEvents: 'none' }, t2 + 1.3)
      splashTo(1, 2, pointOf(focus), 0.85, 'power2.out', t2 + 1.3)
      swapAt = t2 + 1.3
    } else {
      tl.fromTo(wipes[i], { xPercent: -101 }, { xPercent: 101, duration: 1.1, ease: 'power1.inOut' }, t2 + 0.7).set(pg, { opacity: 0, pointerEvents: 'none' }, t2 + 1.25)
      swapAt = t2 + 1.25
    }
  })
  // Tabbing to a link on a plate that is not showing scrolls the story to that plate.
  pages.forEach((pg, i) => {
    const onFocus = () => {
      const st = tl.scrollTrigger
      if (!st || pg.style.opacity !== '0') return
      scrollToY(st.start + (Math.min(marks[i] + 2.6, tl.duration()) / tl.duration()) * (st.end - st.start))
    }
    pg.addEventListener('focusin', onFocus)
    cleanups.push(() => pg.removeEventListener('focusin', onFocus))
  })
  tl.fromTo($(sec, '.novel__track i'), { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: tl.duration() }, 0)
  return () => cleanups.forEach((c) => c())
}

export function setupHome(root: HTMLElement, reduced: boolean): Cleanup {
  const cleanups: Array<Cleanup | void> = []
  const lite = isLite(reduced)
  cleanups.push(hero(root, reduced, lite))
  cleanups.push(manifesto(root, lite))
  cleanups.push(novel(root, lite, reduced))
  return () => cleanups.forEach((c) => c && c())
}
