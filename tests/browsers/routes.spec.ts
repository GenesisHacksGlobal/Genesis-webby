import { expect, test } from '@playwright/test'
import { fileName, ROUTES, UNKNOWN } from './support/site'
import { eventually, readThrough, STAGES, visit } from './support/visit'

for (const path of [...ROUTES, UNKNOWN]) {
  test(`${path} reads as a visitor sees it`, async ({ page }, info) => {
    const { status, errors } = await visit(page, path, { stages: STAGES })

    expect(status, 'HTTP status').toBe(path === UNKNOWN ? 404 : 200)
    const text = await page.locator('main').innerText()
    expect.soft(text.length, `characters of text in <main> after load: "${text.slice(0, 80)}…"`).toBeGreaterThan(200)
    expect.soft(await eventually(page, 'removed', 1000), 'text missing for screen readers before scrolling').toEqual([])

    await readThrough(page)
    expect.soft(await eventually(page, 'hidden'), 'text left hidden after scrolling down and back').toEqual([])
    expect.soft(await eventually(page, 'masked'), 'text left cut off by its line mask').toEqual([])
    expect.soft(await eventually(page, 'counting'), 'counters not on their final figure').toEqual([])

    const { width } = page.viewportSize()!
    const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect.soft(pageWidth, `page width; too wide: ${(await page.evaluate((w) => window.suite.wide(w), width)).join('; ')}`).toBeLessThanOrEqual(width + 1)

    expect.soft(await eventually(page, 'markup'), 'accessibility markup').toEqual([])
    await page.screenshot({ path: `shots/${info.project.name}/${fileName(path)}.png`, fullPage: true, scale: 'css' })
    expect.soft(errors, 'errors').toEqual([])
  })

  test(`${path} with reduced motion`, async ({ page }) => {
    const { errors } = await visit(page, path, { reducedMotion: true })
    expect.soft(await eventually(page, 'hidden', 1000), 'hidden before scrolling').toEqual([])
    await readThrough(page)
    expect.soft(await eventually(page, 'hidden', 1000), 'text hidden').toEqual([])
    expect.soft(await eventually(page, 'counting', 1000), 'counters').toEqual([])
    expect.soft(errors, 'errors').toEqual([])
  })

  test(`${path} after a jump to the end`, async ({ page }) => {
    await visit(page, path, { stages: STAGES })
    await page.keyboard.press('End')
    await expect.poll(() => page.evaluate(() => scrollY > 0 ? Math.round(document.documentElement.scrollHeight - innerHeight - scrollY) : -1), { timeout: 5000 }).toBeLessThan(3).catch(() => {})
    console.log(path, await page.evaluate(() => [scrollY, document.documentElement.scrollHeight - innerHeight]))
    expect.soft(await eventually(page, 'hidden'), 'text left hidden').toEqual([])
    expect.soft(await eventually(page, 'masked'), 'text left masked').toEqual([])
    expect.soft(await eventually(page, 'counting'), 'counters').toEqual([])
  })
}
