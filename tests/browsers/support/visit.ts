/** Opens a page the way every spec does: errors recorded, intro skipped, fonts and network settled. */
import { expect, type Page } from '@playwright/test'
import { toolkit, type ToolkitOptions } from './toolkit'

/**
 * Text counts as readable from this opacity up. The audit asks for words to start at 45% or more,
 * so that every state of a scroll effect passes contrast (page 14).
 */
export const READABLE = 0.4

/**
 * Scenes on the home page that scrolling plays like a film and rewinds on the way back: panels
 * stacked in one place and shown in turn, stamps that land, credits that rise and fade. Like the
 * slides of an off-screen carousel, a part of a scene may be faded out while it is not its turn.
 * Two rules still hold for it: its text is never `visibility: hidden`, and it must have been
 * readable at some point while it was on screen. Reduced motion has no scenes, so there every text
 * has to be readable at all times.
 */
export const STAGES = [
  '.hero__foot', // the last lines of the hero, which fade as it scrolls away
  '.mani__item', // the captions of the word sculpture, one per camera angle
  '.npage', // the story plates, stacked and turned
  '.plate .stamp', // the role stamps, which land when a plate arrives
  '.paper', // the newspaper, which spins up out of the dark
  '.ticket', // the ticket, which rises out of its fold
  '.endroll__head, .endroll__row, .endroll__end', // the film credits, which rise, hold and fade
].join(', ')

export type Visit = {
  status: number
  /** The HTML as served, before any script ran. */
  html: string
  /** Script errors, console errors and files that failed to load, so far. */
  errors: string[]
  /** The path of every file asked for, so far. */
  requests: string[]
}

type Options = {
  /** Visit with "reduce motion" on: nothing animates, so all content is in its final state at once. */
  reducedMotion?: boolean
  /** Let the intro play, as on the first page of a session. */
  intro?: boolean
  /** Scroll-driven scenes the hidden-text check knows (STAGES). None by default. */
  stages?: string
}

export async function visit(page: Page, path: string, { reducedMotion = false, intro = false, stages = '' }: Options = {}): Promise<Visit> {
  const errors: string[] = []
  const requests: string[] = []

  page.on('pageerror', (e) => errors.push(`script error: ${e.message}`))
  page.on('console', (m) => {
    // A file that fails to load is recorded below with its address and status; the browser's own line has neither.
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(`console error: ${m.text()}`)
  })
  page.on('response', (r) => {
    // The page's own status is a separate check: 200, or 404 for an unknown address.
    if (r.status() >= 400 && !r.request().isNavigationRequest()) errors.push(`HTTP ${r.status()}: ${r.url()}`)
  })
  // A file that never got an answer (dropped connection, unknown host) has no response to record.
  // Requests the page itself gives up, such as a photo it no longer needs, are not errors.
  page.on('requestfailed', (r) => {
    const reason = r.failure()?.errorText ?? 'no answer'
    if (!/abort|cancel/i.test(reason)) errors.push(`${reason}: ${r.url()}`)
  })
  page.on('request', (r) => requests.push(new URL(r.url()).pathname))

  await withoutAnalytics(page)
  await page.emulateMedia({ reducedMotion: reducedMotion ? 'reduce' : 'no-preference' })
  await page.addInitScript(toolkit, { readable: READABLE, stages } satisfies ToolkitOptions)
  if (!intro) await page.addInitScript(() => sessionStorage.setItem('gh-intro', '1'))

  const response = await page.goto(path)
  if (!response) throw new Error(`${path}: no response`)
  const html = await response.text()
  await settle(page)
  return { status: response.status(), html, errors, requests }
}

/**
 * Vercel Analytics loads from /_vercel, which only exists on Vercel. Answering it here keeps a local
 * run free of that 404, and keeps test visits out of the site's real visitor numbers.
 */
export const withoutAnalytics = (page: Page) => page.route('**/_vercel/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }))

/** Waits until the page has stopped loading, its fonts are in, its scripts run it and no intro covers it. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  // React marks every element it looks after. Until then the page is only the HTML as served.
  await page.waitForFunction(() => Object.keys(document.querySelector('main') ?? {}).some((key) => key.startsWith('__react')))
  await expect(page.locator('.pre').first(), 'the intro has cleared').toBeHidden()
  await expect(page.locator('body'), 'scrolling is unlocked').not.toHaveClass(/is-locked/)
}

/** Reads down the page and back up in steps, as a visitor would, then waits for the photos it met. */
export async function readThrough(page: Page) {
  await page.evaluate(() => window.suite.scroll('foot', 0.6, 120))
  await page.evaluate(() => window.suite.scroll('top', 0.6, 60))
  await photos(page)
}

/** Waits for every photo the page has started to load. */
export async function photos(page: Page) {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete || !i.currentSrc), null, { timeout: 15_000 }).catch(() => {})
}

/**
 * Runs an in-page check until it finds nothing, for up to `patience` ms, and returns its last result.
 * Reveals run for up to about 1.4 s and counters for 2.2 s, so what is left after 4 s is left for good.
 */
export async function eventually(page: Page, check: 'removed' | 'hidden' | 'masked' | 'counting' | 'markup', patience = 4000): Promise<string[]> {
  const until = Date.now() + patience
  for (;;) {
    const found = await page.evaluate((name) => window.suite[name](), check)
    if (!found.length || Date.now() > until) return found
    await page.waitForTimeout(200)
  }
}
