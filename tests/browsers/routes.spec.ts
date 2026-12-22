import { expect, test, type Page } from '@playwright/test'
import { fileName, ROUTES, UNKNOWN } from './support/site'
import { eventually, readThrough, STAGES, visit } from './support/visit'

/**
 * Every page as a visitor gets it: it answers, it is filled from the first paint, nothing on it stays
 * hidden, nothing sticks out, and its markup is sound. Audit of 19 Dec 2026: pages 13 to 16, and the
 * P1 rows of the fix plan on pages 20 and 21.
 */

/** Every kind of page once: all of them but the guide articles, which share one template, plus one article. */
const KINDS = [...ROUTES.filter((path) => !path.startsWith('/guide/')), ROUTES.find((path) => path.startsWith('/guide/'))!, UNKNOWN]

const lettersInMain = (page: Page, html: string) =>
  page.evaluate((h) => (new DOMParser().parseFromString(h, 'text/html').querySelector('main')?.textContent ?? '').trim().length, html)

for (const path of [...ROUTES, UNKNOWN]) {
  test(`${path} reads as a visitor sees it`, async ({ page }, info) => {
    const { status, html, errors } = await visit(page, path, { stages: STAGES })

    expect(status, 'HTTP status').toBe(path === UNKNOWN ? 404 : 200)
    expect.soft(await lettersInMain(page, html), 'characters of text in <main> in the HTML as served').toBeGreaterThan(200)
    expect.soft((await page.locator('main').innerText()).length, 'characters of text in <main> after load').toBeGreaterThan(200)
    expect.soft(await page.evaluate(() => window.suite.flash()), 'text painted and then taken away').toEqual([])
    expect.soft(await eventually(page, 'removed', 1000), 'text that screen readers miss until it is scrolled to').toEqual([])

    await readThrough(page)
    expect.soft(await eventually(page, 'hidden'), 'text left hidden after scrolling down and back').toEqual([])
    expect.soft(await eventually(page, 'masked'), 'lines left cut off by their mask').toEqual([])
    expect.soft(await eventually(page, 'counting'), 'counters not on their final figure').toEqual([])

    const { width } = page.viewportSize()!
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect.soft(pageWidth, `page width; too wide: ${(await page.evaluate((w) => window.suite.wide(w), width)).join('; ')}`).toBeLessThanOrEqual(width + 1)

    expect.soft(await eventually(page, 'markup'), 'accessibility markup').toEqual([])
    await page.screenshot({ path: `shots/${info.project.name}/${fileName(path)}.png`, fullPage: true, scale: 'css' })
    expect.soft(errors, 'errors').toEqual([])
  })

  test(`${path} is complete with reduced motion`, async ({ page }, info) => {
    const { errors } = await visit(page, path, { reducedMotion: true })
    // Nothing moves, so nothing may wait to be scrolled to.
    expect.soft(await eventually(page, 'hidden', 1000), 'text hidden').toEqual([])
    expect.soft(await eventually(page, 'masked', 1000), 'lines cut off by their mask').toEqual([])
    expect.soft(await eventually(page, 'counting', 1000), 'counters not on their final figure').toEqual([])
    expect.soft(errors, 'errors').toEqual([])
    if (path === '/') {
      // A full-page shot of the moving page cannot show scenes that play as you scroll; this one shows them all, standing still.
      await readThrough(page)
      await page.screenshot({ path: `shots/${info.project.name}/home_reduced-motion.png`, fullPage: true, scale: 'css' })
    }
  })
}

/** Stops waiting once the page has been still for 200 ms. */
const stopped = (page: Page) =>
  page.evaluate(async () => {
    for (let last = -1, still = 0; still < 4; last = scrollY) {
      await new Promise((done) => setTimeout(done, 50))
      still = scrollY === last ? still + 1 : 0
    }
  })

for (const path of KINDS) {
  test(`${path} is complete after a jump to its end`, async ({ page }) => {
    await visit(page, path, { stages: STAGES })
    await page.keyboard.press('End')
    await stopped(page)
    expect.soft(await eventually(page, 'hidden'), 'text left hidden').toEqual([])
    expect.soft(await eventually(page, 'masked'), 'lines left cut off by their mask').toEqual([])
    expect.soft(await eventually(page, 'counting'), 'counters not on their final figure').toEqual([])
  })
}
