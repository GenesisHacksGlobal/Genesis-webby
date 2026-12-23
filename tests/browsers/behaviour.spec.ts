import { expect, test, type Page } from '@playwright/test'
import { HEADLINE } from '../../src/data/site'
import { UNKNOWN } from './support/site'
import { settle, visit, withoutAnalytics } from './support/visit'
import { plain } from './support/wording'

/** Audit fixes that are about what a page does, rather than what it says. Audit of 19 Dec 2026, pages 13 to 15. No form is ever sent. */

/** The first visit of a session: nothing in sessionStorage. */
async function firstVisit(page: Page, path: string) {
  await withoutAnalytics(page)
  await page.addInitScript(() => {
    // The intro counts as seen only if somebody could see it: on screen, at some opacity.
    const look = () => {
      const intro = document.querySelector('.pre')
      const style = intro && getComputedStyle(intro)
      if (style && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0.1) (window as unknown as { introSeen: boolean }).introSeen = true
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.goto(path)
  await settle(page)
  return page.evaluate(() => !!(window as unknown as { introSeen?: boolean }).introSeen)
}

for (const path of ['/partner', '/events', '/about', '/privacy', UNKNOWN])
  test(`${path} opens straight away on a first visit, with no intro over it`, async ({ page }) => {
    expect(await firstVisit(page, path), 'the intro covered the page').toBe(false)
  })

test('the intro clears by itself on a first visit to the home page', async ({ page }) => {
  await firstVisit(page, '/')
  await expect(page.locator('h1')).toBeVisible()
  await expect(page.locator('body')).not.toHaveClass(/is-locked/)
})

test('the footer heading fits the page', async ({ page }) => {
  const heading = async (path: string) => {
    await visit(page, path, { reducedMotion: true })
    return plain(await page.locator('.ftr__title').innerText())
  }
  const partner = await heading('/partner')
  for (const path of ['/careers', '/privacy', UNKNOWN]) expect.soft(await heading(path), `${path} ends on the sponsor heading`).not.toBe(partner)
})

test('the 404 page leads home and to the events', async ({ page }) => {
  await visit(page, UNKNOWN, { reducedMotion: true })
  await expect.soft(page.locator('main a[href="/"]').first()).toBeVisible()
  await expect.soft(page.locator('main a[href="/events"]').first()).toBeVisible()
})

test('the contact form does not guess who is writing', async ({ page }) => {
  await visit(page, '/contact', { reducedMotion: true })
  await expect(page.locator('main form select').first()).toHaveValue('')
})

test('forms students fill in ask for their age, unticked and required', async ({ page }) => {
  const age = page.locator('main form').getByRole('checkbox', { name: /18 or older/i })
  const asks = async (where: string) => {
    await expect.soft(age, `${where}: age checkbox`).toHaveCount(1)
    if (!(await age.count())) return
    await expect.soft(age, where).not.toBeChecked()
    await expect.soft(age, where).toHaveAttribute('required', '')
  }
  await visit(page, '/careers', { reducedMotion: true })
  await asks('/careers')
  await visit(page, '/events/hackers-occupied-delhi', { reducedMotion: true })
  await asks('Delhi interest form')
  await visit(page, '/contact', { reducedMotion: true })
  const role = page.locator('main form select').first()
  const students = (await role.locator('option').allTextContents()).filter((label) => /student/i.test(label))
  expect.soft(students.length, 'a student can say so on /contact').toBeGreaterThan(0)
  for (const label of students) {
    await role.selectOption({ label })
    await asks(`/contact as "${label}"`)
  }
})

test('the menu moves between pages without a reload, and each page is complete', async ({ page, isMobile }) => {
  await visit(page, '/')
  await page.evaluate(() => ((window as unknown as { sameVisit: boolean }).sameVisit = true))
  const link = page.locator('header').getByRole('link', { name: 'Events', exact: true }).first()
  if (isMobile || !(await link.isVisible())) await page.locator('header').getByRole('button', { name: /menu/i }).first().click()
  await page.locator('a[href="/events"]:visible').first().click()
  await expect(page).toHaveURL(/\/events$/)
  await expect(page.locator('main h1')).toBeVisible()
  expect.soft(await page.evaluate(() => (window as unknown as { sameVisit?: boolean }).sameVisit), 'no full reload').toBe(true)
  await expect.poll(async () => plain(await page.locator('main').innerText()), { message: 'the archive counts its events' }).toContain(HEADLINE.eventsLabel)
})
