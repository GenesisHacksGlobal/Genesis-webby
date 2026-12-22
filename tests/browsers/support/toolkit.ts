/**
 * The checks that run inside the page. visit() loads `toolkit` before the site's own scripts, and
 * the specs call it as `suite`. The function is sent to the browser as text, so everything it uses
 * must be inside it.
 */

export type Suite = {
  /** Text on the first screen that could be read while the page loaded, and then went away. */
  flash(): string[]
  /** Text in <main> that is `visibility: hidden`: absent for screen readers and find-in-page. */
  removed(): string[]
  /** Text in <main> a visitor cannot read now: removed, or below the readable opacity. */
  hidden(): string[]
  /** Headings and revealed text pushed out of their own line mask: a reveal that stopped part-way. */
  masked(): string[]
  /** Count-ups that do not show their final figure. */
  counting(): string[]
  /** Text and counters above the screen that are not finished: what a jump down the page skipped. */
  skipped(): string[]
  /** Accessibility markup errors anywhere on the page. */
  markup(): string[]
  /** What makes the page wider than `width`, widest first. */
  wide(width: number): string[]
  /** Every word the page gives a visitor or a screen reader: text, whether shown or not, and labels. */
  words(): string
  /** Scrolls to the foot of the page in steps, or back to the top, noting how readable stage text gets. */
  scroll(to: 'foot' | 'top', step: number, pause: number): Promise<void>
}

declare global {
  interface Window {
    suite: Suite
  }
}

export type ToolkitOptions = {
  /** The lowest opacity that counts as readable. */
  readable: number
  /** Scroll-driven scenes (see STAGES in visit.ts). */
  stages: string
}

export function toolkit({ readable, stages }: ToolkitOptions) {
  type Finding = { el: Element; cause: string }

  const root = () => document.documentElement
  const main = () => document.querySelector('main') ?? document.body
  const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
  const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
  const letters = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, '')
  const quote = (s: string | null | undefined) => {
    const t = clean(s)
    return `"${t.length > 48 ? `${t.slice(0, 47)}…` : t}"`
  }
  /** 'p.lead[data-fx="fade"]'; an element with neither class nor data-fx is placed by its parent: 'div in div.acc__panel'. */
  const name = (el: Element): string => {
    const classes = (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean).slice(0, 2)
    const fx = el.getAttribute('data-fx')
    const own = el.tagName.toLowerCase() + classes.map((c) => `.${c}`).join('') + (fx ? `[data-fx="${fx}"]` : '')
    return classes.length || fx || !el.parentElement || el === main() ? own : `${own} in ${name(el.parentElement)}`
  }
  /** One line per cause: '4 texts, opacity 0.25 from figcaption.ncap: "Nobody knows anyone yet.", …' */
  function report(found: Finding[]): string[] {
    const byCause = new Map<string, Element[]>()
    for (const { el, cause } of found) byCause.set(cause, [...(byCause.get(cause) ?? []), el])
    return [...byCause].map(([cause, els]) => `${els.length} text${els.length === 1 ? '' : 's'}, ${cause}: ${els.slice(0, 3).map((el) => quote(el.textContent)).join(', ')}${els.length > 3 ? ' …' : ''}`)
  }

  /* ---- which text counts ---- */

  /**
   * An animated line is cut into aria-hidden pieces, and the whole sentence goes to screen readers in
   * an aria-label around them (GSAP SplitText) or in an sr-only copy beside them (Chars.tsx). The
   * pieces are still what everybody else reads, so they count as text.
   */
  function isDecoration(el: Element): boolean {
    let outer: Element | null = null
    for (let n: Element | null = el; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true') outer = n
    if (!outer) return false
    const labelled = outer.closest('[aria-label]')
    if (labelled && letters(labelled.getAttribute('aria-label')) === letters(labelled.textContent)) return false
    const copy = outer.previousElementSibling
    return !(copy?.matches('.sr-only') && letters(copy.textContent) === letters(outer.textContent))
  }

  /** The box fixed over the page around this element, like the story clock, which steps aside for the text under it. A pinned scene is not one. */
  function overlayOf(el: Element): Element | null {
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement)
      if (getComputedStyle(n).position === 'fixed' && !n.parentElement?.matches('.pin-spacer')) return n
    return null
  }

  /**
   * Elements in <main> with text of their own that a sighted visitor is meant to read. Left out:
   * decoration (aria-hidden), copies for screen readers (sr-only), closed <details> and closed
   * accordions (which are `inert`), layouts for another screen width (display: none), slides parked
   * beside the screen in a carousel, and overlays.
   */
  function texts(wanted: (el: Element) => boolean = () => true): Element[] {
    const found = new Set<Element>()
    const walk = document.createTreeWalker(main(), NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const el = walk.currentNode.parentElement
      if (!el || found.has(el) || !walk.currentNode.nodeValue?.trim() || !wanted(el)) continue
      if (el.closest('.sr-only, [inert], script, style, template, noscript') || isDecoration(el)) continue
      if (el.closest('details:not([open])') && !el.closest('summary')) continue
      const box = el.getBoundingClientRect()
      if (!el.getClientRects().length || box.right <= 0 || box.left >= root().clientWidth || overlayOf(el)) continue
      found.add(el)
    }
    return [...found]
  }

  /* ---- why a text cannot be read ---- */

  /** Opacity as seen: the element's own, times that of everything around it. */
  function opacity(el: Element, seen: Map<Element, number>): number {
    let total = seen.get(el)
    if (total === undefined) {
      total = Number(getComputedStyle(el).opacity) * (el.parentElement ? opacity(el.parentElement, seen) : 1)
      seen.set(el, total)
    }
    return total
  }
  const isRemoved = (el: Element) => getComputedStyle(el).visibility !== 'visible'
  /** The outermost element that hides this one. */
  function removedBy(el: Element): string {
    let from = el
    for (let n: Element | null = el; n && isRemoved(n); n = n.parentElement) from = n
    return `visibility: hidden from ${name(from)}`
  }
  /** The faintest element around this one. */
  function fadedBy(el: Element): string {
    let from = el
    const own = (n: Element) => Number(getComputedStyle(n).opacity)
    for (let n: Element | null = el; n; n = n.parentElement) if (own(n) < own(from)) from = n
    return `opacity ${Math.round(own(from) * 100) / 100} from ${name(from)}`
  }
  /** Why nobody can see this text now, or '' when they can. */
  const unseen = (el: Element, seen: Map<Element, number>) => (isRemoved(el) ? removedBy(el) : opacity(el, seen) < readable ? fadedBy(el) : '')

  /** Text the site reveals line by line behind a mask. Other clipped boxes, such as the draggable photo field, cut text off by design. */
  const isRevealed = (el: Element) => !!el.closest('[data-fx], h1, h2, h3')
  /** The mask that cuts off more than half of this line, or ''. */
  function maskedBy(el: Element): string {
    const box = el.getBoundingClientRect()
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (!/hidden|clip/.test(getComputedStyle(n).overflowY)) continue
      const mask = n.getBoundingClientRect()
      if (Math.min(box.bottom, mask.bottom) - Math.max(box.top, mask.top) < box.height / 2) return `cut off by ${name(n)}`
    }
    return ''
  }

  /* ---- scenes ---- */

  const onStage = (el: Element) => !!stages && !!el.closest(stages)
  /** The most readable each stage text has been while it was on screen; nothing for a text that never was. */
  const best = new WeakMap<Element, number>()
  function watchStages() {
    if (!stages) return
    const seen = new Map<Element, number>()
    for (const el of texts(onStage)) {
      const box = el.getBoundingClientRect()
      const middle = (box.top + box.bottom) / 2
      if (middle < 0 || middle > root().clientHeight) continue
      best.set(el, Math.max(best.get(el) ?? 0, isRemoved(el) ? 0 : opacity(el, seen)))
    }
  }

  /* ---- the first screen, from the first paint on ---- */

  const first = { most: 0, mostAt: 0, least: 0, leastAt: 0 }
  let watching = true
  function watchFirstScreen() {
    if (!watching || scrollY > 0) return void (watching = false)
    if (document.querySelector('main')) {
      const seen = new Map<Element, number>()
      const top = (el: Element) => el.getBoundingClientRect().top
      const onScreen = (el: Element) => top(el.closest('section') ?? el) < root().clientHeight && top(el) < root().clientHeight
      let count = 0
      for (const el of texts(onScreen))
        if (!unseen(el, seen) && !(isRevealed(el) && maskedBy(el))) for (const node of el.childNodes) if (node.nodeType === Node.TEXT_NODE) count += letters(node.nodeValue).length
      const at = Math.round(performance.now())
      if (count >= first.most) Object.assign(first, { most: count, mostAt: at, least: count, leastAt: at })
      else if (count < first.least) Object.assign(first, { least: count, leastAt: at })
    }
    setTimeout(() => requestAnimationFrame(watchFirstScreen), 40)
  }
  requestAnimationFrame(watchFirstScreen)

  /* ---- counters ---- */

  /** What each counter says in the HTML as served. The page turns 'interactive' once its HTML is read, before the site's own scripts run. */
  const served = new WeakMap<Element, string>()
  document.addEventListener('readystatechange', () => {
    if (document.readyState === 'interactive') document.querySelectorAll('[data-count]').forEach((el) => served.set(el, clean(el.textContent)))
  })
  function wrongCounters(): Finding[] {
    const figure = new Intl.NumberFormat('en-IN')
    return [...main().querySelectorAll<HTMLElement>('[data-count]')].flatMap((el) => {
      const final = served.get(el) ?? figure.format(Number(el.dataset.count)) + (el.dataset.suffix ?? '')
      const shown = clean(el.textContent)
      return shown === final ? [] : [{ el, cause: `${name(el)} shows "${shown}", not "${final}"` }]
    })
  }

  /* ---- the checks ---- */

  function flash(): string[] {
    watching = false
    // A third is more than a rotating word or a late font can take away.
    return first.least > first.most * 0.67 ? [] : [`${first.most} letters could be read ${first.mostAt} ms into the visit, but only ${first.least} at ${first.leastAt} ms`]
  }

  const removed = () => report(texts(isRemoved).map((el) => ({ el, cause: removedBy(el) })))

  function hidden(): string[] {
    const seen = new Map<Element, number>()
    const found: Finding[] = []
    for (const el of texts()) {
      const cause = unseen(el, seen)
      if (!cause) continue
      if (!onStage(el) || isRemoved(el)) found.push({ el, cause })
      else if ((best.get(el) ?? 1) < readable) found.push({ el, cause: `faint the whole time it was on screen, ${cause}` })
    }
    return report(found)
  }

  const masked = () =>
    report(
      texts((el) => isRevealed(el) && !onStage(el))
        .map((el) => ({ el, cause: maskedBy(el) }))
        .filter((f) => f.cause),
    )

  const counting = () => wrongCounters().map((f) => f.cause)

  function skipped(): string[] {
    // A reveal moves its whole element, so it is over once the bottom of that element has left the screen.
    const above = (el: Element) => (el.closest('[data-fx]') ?? el).getBoundingClientRect().bottom < 0
    const seen = new Map<Element, number>()
    return [
      ...report(
        texts((el) => above(el) && !onStage(el))
          .map((el) => ({ el, cause: unseen(el, seen) || (isRevealed(el) ? maskedBy(el) : '') }))
          .filter((f) => f.cause),
      ),
      ...wrongCounters()
        .filter((f) => above(f.el))
        .map((f) => f.cause),
    ]
  }

  function markup(): string[] {
    const all = (selector: string) => [...document.querySelectorAll(selector)]
    const bad: string[] = []
    all('img:not([alt])').forEach((el) => bad.push(`img without alt: ${el.getAttribute('src')}`))

    // ARIA allows no name on these unless they have a role; browsers drop it, and PageSpeed reports "prohibited ARIA attributes".
    all('span, div, p, b, i, em, strong, small, code, sub, sup, del, ins, caption')
      .filter((el) => (el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby')) && !el.getAttribute('role'))
      .forEach((el) => bad.push(`aria-label on an element with no role: ${name(el)} ${quote(el.getAttribute('aria-label'))}`))

    all('ul > *, ol > *')
      .filter((el) => !/^(LI|SCRIPT|TEMPLATE)$/.test(el.tagName))
      .forEach((el) => bad.push(`${el.tagName.toLowerCase()} straight inside a list, with no <li>: ${name(el)} ${quote(el.textContent)}`))
    all('li')
      .filter((el) => !el.parentElement?.matches('ul, ol, menu'))
      .forEach((el) => bad.push(`li outside a list: ${name(el)} ${quote(el.textContent)}`))
    all('a a, a button, button a, button button').forEach((el) => bad.push(`link or button inside another: ${name(el)} ${quote(el.textContent)}`))

    // The Tab key still walks through the controls of a panel folded to nothing, or of an overlay faded to nothing, unless it is `inert`.
    const seen = new Map<Element, number>()
    const inTheDark = new Map<Element, Element[]>()
    all('a[href], button, input, select, textarea')
      .filter((el) => (el as HTMLElement).tabIndex >= 0 && !el.closest('[inert], [aria-hidden="true"]') && !isRemoved(el) && el.getClientRects().length)
      .forEach((el) => {
        let box = opacity(el, seen) < 0.1 ? overlayOf(el) : null
        for (let n = el.parentElement; n && n !== document.body && !box; n = n.parentElement) if (/hidden|clip/.test(getComputedStyle(n).overflowY) && n.getBoundingClientRect().height < 1) box = n
        if (box) inTheDark.set(box, [...(inTheDark.get(box) ?? []), el])
      })
    inTheDark.forEach((els, box) => bad.push(`${els.length} controls the Tab key reaches while nobody can see them, in ${name(box)}: ${els.slice(0, 3).map((el) => quote(el.textContent)).join(', ')}${els.length > 3 ? ' …' : ''}`))

    all('table')
      .filter((el) => !el.querySelector(':scope > caption'))
      .forEach((el) => bad.push(`table without a caption: ${name(el)} ${quote(el.textContent)}`))

    const headings = all('h1, h2, h3, h4, h5, h6').filter((el) => !el.closest('[aria-hidden="true"]') && el.getClientRects().length)
    const tops = headings.filter((el) => el.tagName === 'H1')
    if (tops.length !== 1) bad.push(`${tops.length} h1 headings, not 1${tops.length ? `: ${tops.map((el) => quote(el.textContent)).join(', ')}` : ''}`)
    headings.forEach((el, i) => {
      const level = Number(el.tagName[1])
      const before = i ? Number(headings[i - 1].tagName[1]) : 0
      if (level > before + 1) bad.push(`heading level skipped: h${level} ${quote(el.textContent)} follows ${before ? `h${before}` : 'nothing'}`)
    })
    return bad
  }

  function wide(width: number): string[] {
    const clipped = (el: Element) => {
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (getComputedStyle(n).overflowX !== 'visible') return true
      return false
    }
    return [...document.body.querySelectorAll('*')]
      .map((el) => ({ el, right: el.getBoundingClientRect().right + scrollX }))
      .filter(({ el, right }) => right > width + 1 && !clipped(el))
      .sort((a, b) => b.right - a.right)
      .slice(0, 3)
      .map(({ el, right }) => `${name(el)} ends at ${Math.round(right)} px`)
  }

  function words(): string {
    const parts = [document.title, document.body.innerText]
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest('script, style, noscript')) parts.push(walk.currentNode.nodeValue ?? '')
    for (const el of document.querySelectorAll('[alt], [aria-label], [title], [placeholder], meta[content]'))
      for (const attribute of ['alt', 'aria-label', 'title', 'placeholder', 'content']) parts.push(el.getAttribute(attribute) ?? '')
    return parts.join('\n')
  }

  async function scroll(to: 'foot' | 'top', step: number, pause: number) {
    const goal = () => (to === 'top' ? 0 : root().scrollHeight - root().clientHeight)
    // The page grows while it scrolls (pinned scenes, late images), so the goal is read at every step.
    for (let i = 0; i < 400 && Math.abs(scrollY - goal()) > 1; i++) {
      const by = Math.round(root().clientHeight * step)
      scrollTo(0, to === 'top' ? Math.max(0, scrollY - by) : Math.min(goal(), scrollY + by))
      await sleep(pause)
      watchStages()
    }
  }

  window.suite = { flash, removed, hidden, masked, counting, skipped, markup, wide, words, scroll }
}
