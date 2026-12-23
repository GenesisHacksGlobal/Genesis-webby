import { gsap } from '../../lib/motion'

/**
 * What the home page's canvases share: a cap on their resolution, a way to start late, and one
 * render loop. Only the scene that fills most of the screen draws in a frame; any other scene in view
 * keeps its last picture. With no scene in view the loop is off.
 */

/** Drawing at a screen's full density costs up to four times the pixels for little visible gain. */
export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 1.25)

/** Run `fn` once, when `el` comes within `margin` (one viewport) of the screen. Returns a cancel. */
export function whenNear(el: Element, fn: () => void, margin = '100% 0px') {
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      io.disconnect()
      fn()
    }
  }, { rootMargin: margin })
  io.observe(el)
  return () => io.disconnect()
}

type Scene = { el: Element; draw: (dt: number) => void; covered: () => boolean }

const inView = new Set<Scene>()
let current: Scene | null = null
let running = false

/** How many pixels of the scene's section are on screen, top to bottom. */
const shown = (s: Scene) => {
  const r = s.el.getBoundingClientRect()
  return Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
}

function pick(): Scene | null {
  const list = [...inView].filter((s) => !s.covered())
  if (list.length < 2) return list[0] ?? null
  return list.reduce((a, b) => {
    const d = shown(b) - shown(a)
    return d > 0 || (d === 0 && b === current) ? b : a
  })
}

// On GSAP's ticker, so a frame is drawn after the scroll tweens that drive it have moved.
const loop = (_time: number, deltaMs: number) => {
  current = pick()
  current?.draw(Math.min(deltaMs / 1000, 0.05))
}

function sync() {
  const want = inView.size > 0
  if (want === running) return
  running = want
  if (want) gsap.ticker.add(loop)
  else {
    gsap.ticker.remove(loop)
    current = null
  }
}

/**
 * Put a scene on the shared loop. `draw` gets the seconds since the last frame. `covered` says the
 * scene is in view but hidden behind something, so another scene may draw. Returns its removal.
 */
export function onStage(el: Element, draw: (dt: number) => void, covered: () => boolean = () => false) {
  const scene: Scene = { el, draw, covered }
  const io = new IntersectionObserver((entries) => {
    if (entries[entries.length - 1].isIntersecting) inView.add(scene)
    else inView.delete(scene)
    sync()
  })
  io.observe(el)
  return () => {
    io.disconnect()
    inView.delete(scene)
    if (current === scene) current = null
    sync()
  }
}

/**
 * Give a finished canvas's GPU memory back now, instead of whenever the browser collects it. It waits
 * for the canvas to leave the page, checking once a second for half a minute: while the next page's
 * code downloads, React hides this page and keeps it in the document, and in development it sets a page
 * up twice on the same canvas.
 */
export function releaseContext(canvas: HTMLCanvasElement, gl: WebGLRenderingContext | WebGL2RenderingContext, tries = 30) {
  window.setTimeout(() => {
    if (canvas.isConnected) {
      if (tries > 0) releaseContext(canvas, gl, tries - 1)
    } else if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }, tries === 30 ? 0 : 1000)
}
