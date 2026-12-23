import { useLayoutEffect, type RefObject } from 'react'
import { gsap, ScrollTrigger, SplitText, isReduced, requestRefresh } from './motion'
import { isFirstViewUncovered, whenRevealed } from './transition'

/**
 * Declarative motion vocabulary. Markup opts in with data attributes; this file is the only
 * place that knows how each one moves. Content is always rendered in its final state, so
 * no-JS and reduced-motion visitors read the page as-is.
 *
 * data-fx="lines|words|chars"  masked type reveal          data-intro  play when the curtain lifts
 * data-fx="fade|stagger"        rise + fade (children)       data-delay  seconds
 * data-fx="rule"                hairline draws from left     data-fx="img"  clip wipe + settle
 * data-fx="scrub-words"         words light up with scroll   data-parallax="0.15"
 * data-count                    the number shown counts up   data-fx="draw"  SVG strokes draw on
 *
 * Rules that keep content readable:
 * - Reveals animate opacity, transform and clip only, never visibility, so what is still waiting
 *   stays in the accessibility tree and in find-in-page.
 * - On the first page view, whatever is already on screen is left exactly as the server sent it.
 * - A reveal whose element is above the viewport (End key, anchor, fast flick) jumps to its end.
 */

type Cleanup = () => void

const FX = '[data-fx], [data-parallax], [data-count]'

/** The end of `el` is above the top of the window: the reader has jumped or scrolled past it. */
const isAbove = (el: Element) => el.getBoundingClientRect().bottom <= 0

/**
 * Elements to leave alone: on the first page view, with nothing covering the page, everything in
 * the viewport or above it. Read before any effect moves the layout, so it matches what is on screen.
 */
function onScreenNow(root: HTMLElement): Set<Element> {
  if (!isFirstViewUncovered()) return new Set()
  return new Set(Array.from(root.querySelectorAll(FX)).filter((el) => el.getBoundingClientRect().top < window.innerHeight))
}

/**
 * For a page's own opening timeline (paused, built from `from` states). Plays it when the curtain or
 * the preloader lifts; on a first page view that is already on screen it jumps to the end instead,
 * so painted content never disappears and comes back.
 */
export function playIntro(anim: gsap.core.Animation) {
  if (isFirstViewUncovered()) anim.progress(1)
  else void whenRevealed().then(() => anim.play())
}

type Reveal = {
  /** Start (or resume) the reveal. */
  play: () => void
  /** Jump to the final state. Must be safe to call at any time, more than once. */
  finish: () => void
}

/**
 * Plays a reveal when its element scrolls in, or, for data-intro, when the curtain lifts. If the
 * element is above the viewport by then, or passes the top edge while still moving, the reveal
 * finishes at once.
 */
function onEnter(el: HTMLElement, r: Reveal, start = 'clamp(top 88%)') {
  const run = () => (isAbove(el) ? r.finish() : r.play())
  // Nothing covers the first view, so an intro below the fold is an ordinary scroll reveal.
  const intro = el.hasAttribute('data-intro') && !isFirstViewUncovered()
  ScrollTrigger.create({
    trigger: el,
    start: intro ? 'top bottom' : start,
    end: 'bottom top',
    onEnter: intro ? undefined : run,
    // Also fires, right after onEnter, when one jump goes from before the start to past the end.
    onLeave: r.finish,
  })
  if (intro) void whenRevealed().then(run)
}

/** A reveal made of one animation built now, in its hidden "from" state. */
function animated(anim: gsap.core.Animation): Reveal {
  anim.pause()
  return { play: () => void (anim.progress() < 1 && anim.play()), finish: () => void (anim.progress() < 1 && anim.progress(1)) }
}

function delayOf(el: HTMLElement) {
  return Number(el.dataset.delay || 0)
}

const isHeading = (el: Element) => /^H[1-6]$/.test(el.tagName)

/** Masked type. The split is undone when the reveal ends, however it ends. */
function typeReveal(el: HTMLElement): Reveal & { revert: Cleanup } {
  const kind = el.dataset.fx as 'lines' | 'words' | 'chars'
  let playing = false
  let done = false
  let split: SplitText | null = null
  const finish = () => {
    if (done) return
    done = true
    split?.revert()
  }
  let anim: gsap.core.Animation | null = null
  split = SplitText.create(el, {
    type: kind === 'lines' ? 'lines' : kind === 'words' ? 'words,lines' : 'chars,words,lines',
    mask: kind,
    linesClass: 'fx-line',
    // The label is for text cut into letters and for headings; naming a paragraph is not allowed.
    aria: kind === 'chars' || isHeading(el) ? 'auto' : 'none',
    // Splits again when a font arrives or the width changes, and carries the animation over.
    autoSplit: true,
    onSplit: (self) => {
      anim = gsap.from(self[kind], {
        yPercent: kind === 'chars' ? 115 : 108,
        rotate: kind === 'lines' ? 0 : 4,
        duration: kind === 'lines' ? 1.15 : 1,
        stagger: kind === 'lines' ? 0.085 : kind === 'words' ? 0.035 : 0.018,
        delay: delayOf(el),
        ease: 'expo.out',
        paused: !playing,
        onComplete: finish,
      })
      return anim
    },
  })
  return {
    play: () => {
      if (done) return
      playing = true
      anim?.play()
    },
    finish,
    revert: finish,
  }
}

/**
 * Counts up to the number the markup shows, so it always ends on the visible text. Nothing changes
 * until the reader is there to watch; ending, jumping past or leaving puts the original nodes back.
 */
function countReveal(el: HTMLElement): (Reveal & { revert: Cleanup }) | null {
  const [, before, digits, after] = (el.textContent ?? '').match(/^([^\d]*)(\d[\d,]*)([^\d]*)$/) ?? []
  const end = Number(digits?.replace(/,/g, ''))
  if (!end) return null
  const fmt = new Intl.NumberFormat('en-IN', { useGrouping: digits.includes(',') })
  const nodes = Array.from(el.childNodes)
  const state = { v: 0 }
  let tween: gsap.core.Tween | null = null
  let done = false
  const finish = () => {
    if (done) return
    done = true
    if (!tween) return
    tween.kill()
    el.replaceChildren(...nodes)
  }
  const render = () => {
    el.textContent = before + fmt.format(Math.round(state.v)).padStart(digits.startsWith('0') ? digits.length : 1, '0') + after
  }
  return {
    play: () => {
      if (done || tween) return
      tween = gsap.to(state, { v: end, duration: 2.2, delay: delayOf(el), ease: 'expo.out', onUpdate: render, onComplete: finish })
      render()
    },
    finish,
    revert: finish,
  }
}

export function applyFx(root: HTMLElement, leave: Set<Element> = new Set()): Cleanup[] {
  const cleanups: Cleanup[] = []
  if (isReduced()) return cleanups
  const q = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel)).filter((el) => !leave.has(el))

  // ---- type reveals ------------------------------------------------------------
  q('[data-fx="lines"], [data-fx="words"], [data-fx="chars"]').forEach((el) => {
    const r = typeReveal(el)
    onEnter(el, r)
    cleanups.push(r.revert)
  })

  q('[data-fx="fade"]').forEach((el) => {
    onEnter(el, animated(gsap.from(el, { y: 36, opacity: 0, duration: 1.1, delay: delayOf(el), ease: 'expo.out', clearProps: 'transform,opacity' })))
  })

  q('[data-fx="stagger"]').forEach((el) => {
    const kids = Array.from(el.children)
    if (!kids.length) return
    onEnter(
      el,
      animated(gsap.from(kids, { y: 40, opacity: 0, duration: 1, stagger: 0.07, delay: delayOf(el), ease: 'expo.out', clearProps: 'transform,opacity' })),
      'clamp(top 90%)',
    )
  })

  q('[data-fx="rule"]').forEach((el) => {
    onEnter(el, animated(gsap.from(el, { scaleX: 0, transformOrigin: '0% 50%', duration: 1.4, delay: delayOf(el), ease: 'expo.inOut' })), 'clamp(top 95%)')
  })

  q('[data-fx="img"]').forEach((el) => {
    const img = el.querySelector('img')
    const tl = gsap.timeline({ delay: delayOf(el) })
    tl.fromTo(el, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1.4, ease: 'expo.inOut' })
    if (img) tl.fromTo(img, { scale: 1.35 }, { scale: 1, duration: 1.8, ease: 'expo.out' }, 0.1)
    onEnter(el, animated(tl), 'clamp(top 92%)')
  })

  q('[data-fx="draw"]').forEach((el) => {
    const paths = Array.from(el.querySelectorAll<SVGGeometryElement>('path, line, rect, circle, polyline'))
    if (!paths.length) return
    const whole = () => paths.forEach((p) => p.style.removeProperty('stroke-dasharray'))
    paths.forEach((p) => (p.style.strokeDasharray = `${p.getTotalLength?.() || 0}`))
    onEnter(
      el,
      animated(
        gsap.from(paths, {
          strokeDashoffset: (_, p: SVGGeometryElement) => p.getTotalLength?.() || 0,
          duration: 1.6, stagger: 0.02, delay: delayOf(el), ease: 'power3.inOut', clearProps: 'strokeDashoffset', onComplete: whole,
        }),
      ),
    )
    cleanups.push(whole)
  })

  // ---- scrubbed --------------------------------------------------------------------
  q('[data-fx="scrub-words"]').forEach((el) => {
    // Words only, as inline spans: the text wraps by itself, so nothing needs splitting again, and it
    // stays plain text to a screen reader. These are the lowest opacities that pass contrast for
    // large text on ink: 0.45 for paper-coloured words, 0.8 for the red ones.
    const split = SplitText.create(el, { type: 'words', tag: 'span', aria: 'none' })
    gsap.fromTo(
      split.words,
      { opacity: (_, w: Element) => (w.closest('em') ? 0.8 : 0.45) },
      { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 48%', scrub: true } },
    )
    cleanups.push(() => split.revert())
  })

  q('[data-parallax]').forEach((el) => {
    const v = Number(el.dataset.parallax || 0.15)
    gsap.fromTo(
      el,
      { yPercent: -v * 50 },
      { yPercent: v * 50, ease: 'none', scrollTrigger: { trigger: el.parentElement || el, start: 'top bottom', end: 'bottom top', scrub: true } },
    )
  })

  q('[data-count]').forEach((el) => {
    const r = countReveal(el)
    if (!r) return
    // Inside another reveal the number is still hidden when it drops to 0. On its own it starts as it
    // enters, so the reader never sees the final figure reset.
    onEnter(el, r, el.parentElement?.closest('[data-fx]') ? 'clamp(top 88%)' : 'clamp(top 98%)')
    cleanups.push(r.revert)
  })

  return cleanups
}

/**
 * Runs the declarative vocabulary plus an optional page-specific setup inside one gsap context,
 * then sorts and refreshes ScrollTrigger so pins and later triggers agree on positions.
 */
export function useFx(
  ref: RefObject<HTMLElement | null>,
  setup?: (root: HTMLElement, reduced: boolean) => void | Cleanup,
  deps: unknown[] = [],
) {
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    let extra: Cleanup[] = []
    let custom: void | Cleanup
    const leave = onScreenNow(root)
    const ctx = gsap.context(() => {
      custom = setup?.(root, isReduced())
      extra = applyFx(root, leave)
    }, root)
    requestRefresh()
    return () => {
      extra.forEach((fn) => fn())
      if (typeof custom === 'function') custom()
      ctx.revert()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
