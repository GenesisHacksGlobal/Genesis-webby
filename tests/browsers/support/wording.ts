/** Words that must not come back, and dates and places that are not public yet. */
import { DELHI, EVENT_HOURS, EVENTS, LINEUP } from '../../../src/data/site'

/** One spelling for everything a page can print: lower case, plain dashes and quotes, single spaces. */
export const plain = (s: string) =>
  s
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .toLowerCase()

/** Lines the audit of 19 Dec 2026 took off the site, with the page of the audit that says why. */
const REMOVED: Array<[phrase: string, why: string]> = [
  ['Mid-January', 'the old Delhi date; every Delhi fact comes from DELHI in src/data/site.ts (p. 12, 20)'],
  ['Innovate 4.0', 'not in the events sheet; the IIT Delhi event was Devcation (p. 8)'],
  ['Event Partner in each', 'Genesis organised one of the four proof events (p. 8, 11)'],
  ['100+ events', 'the archive holds an exact number: HEADLINE.eventsLabel (p. 7)'],
  ['180+', 'the lineup is counted: LINEUP_TOTAL (p. 8)'],
  ['19 cities', 'counts six Delhi NCR areas as cities: use CITIES_LABEL (p. 8)'],
  ['to Nov 2026', 'the newest event is older than that: use EVENT_TOTALS.latestLabel (p. 8)'],
  ['Counted, not estimated', 'the sheet holds estimates (p. 7, 11)'],
  ['36 hours', 'the next event runs for EVENT_HOURS (p. 10)'],
  ['Not 36 weeks', 'the next event runs for EVENT_HOURS (p. 10)'],
  ['T+36', 'the story clock stops at EVENT_HOURS (p. 10)'],
  ['Hackathons in rooms nobody expected', 'rewritten in the copy table (p. 10)'],
  ['We say the number out loud', 'rewritten in the copy table (p. 10)'],
  ['They remember.', 'an unproven claim, rewritten in the copy table (p. 11)'],
  ['Leave with names, not CVs', 'rewritten in the copy table (p. 11)'],
  ['Every hackathon worth being at', 'rewritten in the copy table (p. 11)'],
  ['See open roles', 'there are none: the link is "Ways to join" (p. 12, 22)'],
]

/** Whole words only: '180+' is not in '1,180+', and '19 cities' is not in '119 cities'. */
function pattern(phrase: string) {
  const p = plain(phrase)
  const before = /^\d/.test(p) ? '(?<![\\w.,])' : /^\w/.test(p) ? '(?<!\\w)' : ''
  return new RegExp(before + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + (/\w$/.test(p) ? '(?!\\w)' : ''), 'g')
}
const PHRASES = REMOVED.map(([phrase, why]) => ({ phrase, why, re: pattern(phrase) }))

/**
 * Names that must not ship but cannot be written in a public repository, such as a host event that
 * is not announced yet: PLAYWRIGHT_BANNED="first name|second name". A match is reported by its
 * position in the list, never by the name.
 */
export const PRIVATE = (process.env.PLAYWRIGHT_BANNED ?? '').split('|').filter((s) => s.trim()).map(pattern)

const [monthName, year] = plain(DELHI.month).split(' ')
const month = new Date(`1 ${DELHI.month}`).getMonth() + 1
/**
 * Any exact day in the month Delhi is planned for, however it is written: 'D Month YYYY', 'D–D Mon',
 * 'Month D', 'YYYY-MM-DD', 'DD/MM/YY'. A different year straight after it means another event.
 */
const DAY_IN_DELHI_MONTH = (() => {
  const day = '(?:0?[1-9]|[12]\\d|3[01])(?:st|nd|rd|th)?(?!\\d)'
  const days = `${day}(?: ?(?:-|to|and|&) ?${day})?`
  const name = `${monthName.slice(0, 3)}(?:${monthName.slice(3)})?(?![a-z])\\.?`
  const otherYear = `(?!,? '?(?!${year}|${year.slice(2)}(?!\\d))\\d{2,4}(?!\\d))`
  const mm = `0?${month}`
  return new RegExp(
    [
      `(?<![\\w:.])${days} (?:of )?${name}${otherYear}`,
      `(?<![a-z])${name} ${days}${otherYear}`,
      `${year}-${String(month).padStart(2, '0')}-\\d{2}`,
      `(?<!\\d)\\d{1,2}([/.])${mm}\\1(?:${year}|${year.slice(2)})(?!\\d)`,
    ].join('|'),
    'g',
  )
})()
/** Dates that are public: every row of the archive, and the "last updated" line of a page. */
const ARCHIVE_DATES = [...new Set(EVENTS.flatMap((e) => (e.date ? [plain(e.date)] : [])))].sort((a, b) => b.length - a.length)
const withoutPublicDates = (text: string) => ARCHIVE_DATES.reduce((t, d) => t.replaceAll(d, ' '), text).replace(/updated:?(?: on)? \d{1,2} [a-z]+ \d{4}/g, ' ')

const around = (text: string, at: number, length: number) => `…${text.slice(Math.max(0, at - 24), at + length + 24).trim()}…`

/** What is wrong with the wording of a text: removed lines, private names, and Delhi days before they are confirmed. */
export function badWording(raw: string): string[] {
  const text = plain(raw)
  const found = new Set<string>()
  for (const { phrase, why, re } of PHRASES) {
    const hits = [...text.matchAll(re)]
    if (hits.length) found.add(`"${phrase}" (${around(text, hits[0].index, phrase.length)}): ${why}`)
  }
  PRIVATE.forEach((re, i) => text.match(re) && found.add(`name ${i + 1} from PLAYWRIGHT_BANNED`))
  if (!DELHI.datesConfirmed) {
    const open = withoutPublicDates(text)
    // The digits are masked: a report must not spread a date that is not public.
    for (const m of open.matchAll(DAY_IN_DELHI_MONTH)) found.add(`an exact day in ${DELHI.month} (${around(open, m.index, m[0].length).replace(/\d/g, '#')}), while DELHI.datesConfirmed is false`)
  }
  return [...found]
}

/** Stamps on the story clock ('T+06:00', 'H+22') later than the end of the event. */
export function pastTheClock(raw: string): string[] {
  const late = [...raw.matchAll(/\b[TH]\+(\d{2})(?::(\d{2}))?/gi)].filter((m) => Number(m[1]) * 60 + Number(m[2] ?? 0) > EVENT_HOURS * 60)
  return [...new Set(late.map((m) => `${m[0]} is past the end of a ${EVENT_HOURS}-hour event`))]
}

/** Archive venues and lineup campuses. While Delhi's venue is not announced, none may appear on its page. */
const PLACES = (() => {
  const areas = new Set(EVENTS.flatMap((e) => [e.city, e.metro]).filter(Boolean).map((s) => plain(s!)))
  const venues = EVENTS.flatMap((e) => (e.venue ? [plain(e.venue), plain(e.venue.split(',')[0])] : []))
  const campuses = LINEUP.filter((t) => t.id === 'campuses').flatMap((t) => t.names.map(plain))
  return [...new Set([...venues, ...campuses])].filter((p) => p.length > 3 && !areas.has(p) && !/^(online|multiple venues?)$/.test(p))
})()
export function venuesNamed(raw: string): string[] {
  const text = plain(raw)
  return PLACES.filter((p) => pattern(p).test(text))
}
