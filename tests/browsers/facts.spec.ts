import { expect, test, type Locator, type Page } from '@playwright/test'
import { CITIES_LABEL, CITY_COUNT, DELHI, EVENT_TOTALS, GALLERY, HEADLINE, LATEST_PARTNER_EVENT, LINEUP_TOTAL, PROOF_EVENTS, PUNE, PUNE_EVENT } from '../../src/data/site'
import { ROUTES, UNKNOWN } from './support/site'
import { photos, visit } from './support/visit'
import { badWording, pastTheClock, plain, PRIVATE, venuesNamed } from './support/wording'

/**
 * What the site says. Every expected value is read from src/data, so a test here fails when a page
 * types a fact by hand, and keeps passing when the data itself is updated. Audit of 19 Dec 2026:
 * pages 7 to 12, and the P0 row on unapproved logos (page 19).
 *
 * These run with reduced motion: they are about the words, and routes.spec.ts covers the motion.
 */

/** The text a visitor can see, in one spelling: CSS capitals, dashes and line breaks do not matter. */
const shown = async (where: Locator) => plain((await where.allInnerTexts()).join('\n'))
/** A figure or phrase as a whole: '14' is not found in '14.5', '2014' or '1,014'. */
const holds = (phrase: string) => new RegExp(`(?<![\\d.,])${plain(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\d%]|[.,]\\d)`)

const open = async (page: Page, path: string) => {
  const seen = await visit(page, path, { reducedMotion: true })
  await page.evaluate(() => window.suite.scroll('foot', 1, 40))
  await photos(page)
  return seen
}

test.describe('home', () => {
  test.beforeEach(async ({ page }) => void (await open(page, '/')))

  test('the hero gives the exact number of events', async ({ page }) => {
    expect(await shown(page.locator('.hero'))).toMatch(holds(HEADLINE.eventsLabel))
  })

  test('every proof plate names its event, the role Genesis played, and one real figure', async ({ page }) => {
    const plates = page.locator('article.plate')
    await expect(plates).toHaveCount(PROOF_EVENTS.length)
    for (const [i, event] of PROOF_EVENTS.entries()) {
      const plate = await shown(plates.nth(i))
      expect.soft(plate, `plate ${i + 1}: event`).toContain(plain(event.name))
      expect.soft(plate, `plate ${i + 1}: role`).toContain(plain(event.roleLabel))
      if (event.fact) expect.soft(plate, `plate ${i + 1}: figure`).toContain(plain(event.fact))
      if (event.date) expect.soft(plate, `plate ${i + 1}: date`).toContain(plain(event.date))
    }
  })

  test('the archive plate counts events and cities as the data does', async ({ page }) => {
    const index = await shown(page.locator('.plate--index'))
    expect.soft(index).toMatch(holds(HEADLINE.eventsLabel))
    expect.soft(index, 'Delhi NCR counts as one city').toMatch(holds(`${CITY_COUNT} cities`))
    expect.soft(index).toMatch(holds(`${EVENT_TOTALS.hackathons} hackathons`))
  })

  test('the lineup shows how many names it holds', async ({ page }) => {
    expect.soft(await shown(page.locator('.lineup__big'))).toMatch(holds(String(LINEUP_TOTAL)))
    expect.soft(await shown(page.locator('.lineup__index summary'))).toMatch(holds(String(LINEUP_TOTAL)))
    await expect.soft(page.locator('.lineup__index li'), 'names in the index').toHaveCount(LINEUP_TOTAL)
  })

  test('participants and registrations are the headline figures', async ({ page }) => {
    const text = plain(await page.evaluate(() => window.suite.words()))
    expect.soft(text).toContain(plain(HEADLINE.participantsLabel))
    expect.soft(text).toContain(plain(HEADLINE.registrationsLabel))
  })
})

test('partner: the audience figures match the headline figures', async ({ page }) => {
  await open(page, '/partner')
  const text = await shown(page.locator('main'))
  expect.soft(text).toContain(plain(HEADLINE.participantsLabel))
  expect.soft(text).toContain(plain(HEADLINE.womenShareLabel))
  expect.soft(text).toMatch(holds(HEADLINE.eventsLabel))
  expect.soft(text).toContain(plain(DELHI.when))
})

test('about: cities are counted as metros', async ({ page }) => {
  await open(page, '/about')
  expect(await shown(page.locator('main'))).toContain(plain(CITIES_LABEL))
})

test('Delhi: the date is the public one, and no venue is named before it is announced', async ({ page }) => {
  await open(page, DELHI.path)
  const text = await shown(page.locator('main'))
  expect.soft(text).toContain(plain(DELHI.when))
  expect.soft(text).toContain(plain(DELHI.venue))
  expect.soft(text).toContain(plain(DELHI.format))
  if (!DELHI.datesConfirmed) expect.soft(venuesNamed(await page.evaluate(() => window.suite.words())), 'venues and campuses on the Delhi page').toEqual([])
})

test('events: the latest card says "Latest partner event" and shows it', async ({ page }) => {
  await open(page, '/events')
  const latest = page.locator('.feat__card--latest')
  expect.soft(await shown(latest)).toContain('latest partner event')
  expect.soft(await shown(latest)).toContain(plain(LATEST_PARTNER_EVENT.title))
  expect.soft(await shown(latest)).toContain(plain(LATEST_PARTNER_EVENT.date!))
  expect.soft(await shown(page.locator('main'))).toMatch(holds(`${EVENT_TOTALS.events}`))
})

test('gallery: one "Next up" card leads to Pune and one to Delhi', async ({ page }) => {
  // The wording of every such card is checked page by page below; this makes sure there are cards to check.
  await open(page, '/gallery')
  for (const to of [PUNE.path, DELHI.path]) await expect.soft(page.locator(`.nextup__link[href="${to}"]`), to).toHaveCount(1)
})

test('Pune: the recap gives the headcount and the prize pool', async ({ page }) => {
  await open(page, PUNE.path)
  const text = await shown(page.locator('main'))
  expect.soft(text).toContain(plain(PUNE_EVENT.participants!))
  expect.soft(text).toContain(plain(PUNE_EVENT.prize!))
  expect.soft(text).toContain(plain(PUNE.when))
})

test('gallery: every photo is there, with its caption and description', async ({ page }) => {
  await open(page, '/gallery')
  const words = plain(await page.evaluate(() => window.suite.words()))
  expect(GALLERY.filter((p) => !words.includes(plain(p.caption)) || !words.includes(plain(p.alt))).map((p) => p.caption), 'photos missing').toEqual([])
})

for (const path of [...ROUTES, UNKNOWN]) {
  test(`${path} keeps to the approved wording and shows no logos`, async ({ page }) => {
    const { requests } = await open(page, path)
    const words = await page.evaluate(() => window.suite.words())

    expect.soft(badWording(words), 'wording').toEqual([])
    expect.soft(pastTheClock(words), 'times').toEqual([])
    expect.soft([...new Set(requests)].filter((r) => /^\/(sponsors|brand-logos)\//.test(r)), 'logos asked for; names only until each brand approves its mark').toEqual([])

    // The shared "Next up" card once put the Delhi date on cards about something else (audit p. 12).
    for (const card of await page.locator('.nextup__link').all()) {
      const to = await card.getAttribute('href')
      const text = await shown(card)
      if (to === DELHI.path) expect.soft(text, 'the Delhi card').toContain(plain(DELHI.when))
      else expect.soft(text, `the card that leads to ${to}`).not.toMatch(new RegExp([DELHI.when, DELHI.whenShort, DELHI.month, 'dates announced'].map((s) => plain(s).replace(/[()]/g, '\\$&')).join('|')))
    }
  })
}

test('names listed in PLAYWRIGHT_BANNED are checked too', () => {
  test.skip(!PRIVATE.length, 'PLAYWRIGHT_BANNED is not set, so names that cannot be written in this repository were not checked. See tests/README.md.')
  expect(PRIVATE.length).toBeGreaterThan(0)
})
