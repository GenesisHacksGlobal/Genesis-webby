import { CITIES_LABEL, CONTACT, DELHI, daysToDelhi, EVENT_HOURS, EVENT_TOTALS, GALLERY, HEADLINE, PUNE, TEAM, clockStamp, wallTime } from './site'
import guide from './guide.json'
import type { FooterKind } from './footer'
import { RULES } from './values'

export type RouteMeta = {
  title: string
  description: string
  /** Hour on the story clock (0..EVENT_HOURS) that stamp and line are computed from. Absent off the clock. */
  hour?: number
  /** Position on the story clock, EVENT_HOURS long (the whole site is one hackathon weekend), e.g. 'T+06:00'. */
  stamp: string
  label: string
  /** One line of narration the transition curtain speaks. */
  line: string
  /** Keep out of search results (robots noindex) and out of the sitemap. */
  noindex?: boolean
  /** Route-specific share image (absolute path under public/). Falls back to the site default. */
  image?: string
  /** Which footer copy closes the page (FOOTERS in footer.ts). Unset means 'sponsor'. */
  footer?: FooterKind
}

/** A route's stamp on the story clock. Throws if the hour is off the clock, so the build fails. */
function stampAt(hour: number) {
  if (!(hour >= 0 && hour <= EVENT_HOURS)) throw new Error(`src/data/routes.ts: hour ${hour} is off the ${EVENT_HOURS}-hour clock`)
  return { hour, stamp: clockStamp(hour) }
}
/** Stamp plus a curtain line that opens with the wall time: at(6, 'Every room so far.') → 'Sat 15:00. Every room so far.' */
const at = (hour: number, words: string) => ({ ...stampAt(hour), line: `${wallTime(hour)}. ${words}` })

/** DELHI.when mid-sentence: a leading 'Late' or 'Mid' goes lower-case; a month name keeps its capital. */
export const delhiWhen = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(DELHI.when) ? DELHI.when : DELHI.when.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
/** The same without its bracketed note: 'late January 2027'. */
const delhiWhenBare = delhiWhen.replace(/\s*\([^)]*\)$/, '')
const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
/** A count as a word: 6 → 'six'. Past ten it stays in digits. */
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n)
/** numberWord with a capital: 6 → 'Six'. */
export const NumberWord = (n: number) => numberWord(n).replace(/^\w/, (c) => c.toUpperCase())
/** 6 → 'six tracks' */
const trackCount = (n: number) => `${numberWord(n)} track${n === 1 ? '' : 's'}`
/** "Delhi '27", from DELHI.edition. */
const delhiShort = `Delhi '${DELHI.edition.slice(-2)}`

// Count down only once the dates are confirmed; until then the stamp names the month (DELHI.stamp).
const delhiStamp = () => {
  const days = DELHI.datesConfirmed ? daysToDelhi() : null
  return days === null ? DELHI.stamp : `T−${String(days).padStart(2, '0')}D`
}

export const ROUTES: Record<string, RouteMeta> = {
  '/': {
    title: 'Genesis Hacks: hackathon partnerships in India',
    description: `Genesis connects companies with India's student hackathon and builder community: ${EVENT_TOTALS.events} events across ${CITIES_LABEL} and ${HEADLINE.participantsLabel} participants. Next up: ${DELHI.name}, ${delhiWhenBare}.`,
    ...at(0, 'Doors open.'), label: 'Hour zero',
  },
  '/about': {
    title: 'About Genesis Hacks',
    description: "Genesis connects companies with India's student hackathon and builder community and runs its own series, Hackers Occupied.",
    ...at(1, "Who's running this?"), label: 'About',
  },
  '/values': {
    title: 'How we run events | Genesis Hacks',
    description: 'The principles Genesis follows when it runs or partners on a hackathon.',
    ...at(2, 'Rules, read aloud.'), label: 'House rules', footer: 'conduct',
  },
  '/team': {
    title: 'Team | Genesis Hacks',
    description: 'The people who run Genesis Hacks.',
    ...at(3, 'Meet the crew.'), label: 'Team', footer: 'team',
  },
  '/events': {
    title: 'Events archive | Genesis Hacks',
    description: 'Every hackathon, meetup and bootcamp Genesis has run or partnered on across India, with the role Genesis played at each.',
    ...at(6, 'Every room so far.'), label: 'Archive',
  },
  '/events/hackers-occupied-pune': {
    title: 'Hackers Occupied Pune 2026 recap | Genesis Hacks',
    description: `${PUNE.name} took place on ${PUNE.when} at ${PUNE.shortWhere}. Schedule, photos and participant certificates.`,
    ...at(12, `The lab floor, ${PUNE.shortWhere}.`), label: 'Pune',
  },
  '/gallery': {
    title: 'Photos from Hackers Occupied Pune | Genesis Hacks',
    description: `Photos from ${PUNE.name}, ${PUNE.when} at ${PUNE.shortWhere}.`,
    ...at(18, "Someone's taking photos."), label: 'Gallery',
  },
  '/partner': {
    title: 'Sponsor a hackathon in India | Genesis Hacks',
    description: 'Sponsor Hackers Occupied Delhi or independent student hackathons across India. Tell us your goal, budget and timeline and we shortlist events that fit.',
    ...at(22, 'The sponsors walk in.'), label: 'Partner',
  },
  '/collaborate': {
    title: 'Co-host, judge or mentor | Genesis Hacks',
    description: 'Co-host a hackathon with Genesis, run a track, list your event, or judge and mentor at one.',
    ...at(19, 'Pull up a chair.'), label: 'Collaborate', footer: 'organiser',
  },
  '/careers': {
    title: 'Join the crew | Genesis Hacks',
    description: 'Help Genesis run hackathons across India. Tell us what you want to work on.',
    ...at(20, 'We need more hands.'), label: 'Join the crew', footer: 'crew',
  },
  '/contact': {
    title: 'Contact | Genesis Hacks',
    description: `Sponsors and partners: email ${CONTACT.email} or call ${CONTACT.phone}. Students and campus communities: use the form.`,
    ...at(21, 'Say hello.'), label: 'Contact',
  },
  '/guide': {
    title: 'How to run a hackathon: a practical guide | Genesis Hacks',
    description: 'A practical guide to planning, funding and running a student hackathon in India.',
    ...at(23, 'Write it down for the next team.'), label: 'Organiser guide', footer: 'guide',
  },
  '/certificates/hackers-occupied-pune': {
    title: 'Hackers Occupied Pune certificates | Genesis Hacks',
    description: 'Participants of Hackers Occupied Pune 2026 can download their certificate with their registered email and phone.',
    ...at(24, 'Proof you were there.'), label: 'Certificates', footer: 'participant',
    noindex: true,
  },
  '/privacy': {
    title: 'Privacy policy | Genesis Hacks',
    description: "How Genesis Hacks collects, uses and protects personal data under India's Digital Personal Data Protection Act, 2023.",
    ...stampAt(23.5), label: 'Privacy', line: 'The small print, in plain words.', footer: 'privacy',
  },
  '/terms': {
    title: 'Terms of service | Genesis Hacks',
    description: 'The terms that apply when you use genesishacks.com.',
    ...stampAt(23.5), label: 'Terms', line: 'The small print, in plain words.', footer: 'terms',
  },
}

const DELHI_META = (): RouteMeta => ({
  title: `${DELHI.name} ${DELHI.edition} | Genesis Hacks`,
  description: `${DELHI.name}: ${DELHI.teams} teams, ${trackCount(DELHI.tracks.length)} (${DELHI.tracks.join(', ')}), ${DELHI.format}, ${DELHI.where}, ${delhiWhen}. Sponsor or register interest.`,
  stamp: delhiStamp(), label: delhiShort, line: 'The clock resets in Delhi.',
})

export const NOT_FOUND: RouteMeta = {
  title: 'Page not found | Genesis Hacks',
  description: 'This page does not exist.',
  stamp: 'T+??:??', label: 'Lost', line: "This hour doesn't exist.",
  noindex: true,
  footer: 'lost',
}

export type GuideArticleMeta = (typeof guide.articles)[number]
/** URL of a guide article. The overview article is the guide's landing page. */
export const guideHref = (a: { categoryId: string; slug: string }) =>
  a.categoryId === 'introduction' && a.slug === 'overview' ? '/guide' : `/guide/${a.categoryId}/${a.slug}`
/** Every guide article URL except the landing page, finished or not. */
export const GUIDE_ARTICLES = guide.articles.filter((a) => guideHref(a) !== '/guide')
export const GUIDE_PUBLISHED = guide.articles.filter((a) => a.status === 'published')

function guideMeta(a: GuideArticleMeta): RouteMeta {
  const draft = a.status !== 'published'
  return {
    ...ROUTES['/guide'],
    title: `${a.title} – Organiser guide | Genesis Hacks`,
    description: `${a.desc.replace(/[.?!]?$/, '.')} ${draft ? 'An outline from' : 'From'} the Genesis Hacks guide to running a student hackathon in India.`,
    label: 'Organiser guide',
    noindex: draft || undefined,
  }
}

export function metaFor(pathname: string): RouteMeta {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/events/hackers-occupied-delhi') return DELHI_META()
  if (ROUTES[path]) return ROUTES[path]
  if (path.startsWith('/guide/')) {
    const a = GUIDE_ARTICLES.find((x) => guideHref(x) === path)
    return a ? guideMeta(a) : NOT_FOUND
  }
  return NOT_FOUND
}

/**
 * Every concrete URL the app serves, for build-time prerendering and the sitemap.
 * Keep in step with the <Route> table in App.tsx.
 */
export function allPaths(): string[] {
  return [...Object.keys(ROUTES), '/events/hackers-occupied-delhi', ...GUIDE_ARTICLES.map(guideHref)]
}

export const REDIRECTS: Record<string, string> = {
  '/sponsors': '/partner',
  '/partners': '/partner',
  '/sponsor': '/partner',
  '/hackers-occupied-pune': '/events/hackers-occupied-pune',
  '/hackers-occupied-delhi': '/events/hackers-occupied-delhi',
  '/certificate': '/certificates/hackers-occupied-pune',
}

export const NAV = {
  primary: [
    { to: '/events', label: 'Events' },
    { to: '/partner', label: 'Partner' },
    { to: '/about', label: 'About' },
    { to: '/guide', label: 'Guide' },
  ],
  groups: [
    {
      title: 'Events',
      links: [
        { to: '/events', label: 'Archive', note: `${EVENT_TOTALS.events} events listed` },
        { to: DELHI.path, label: delhiShort, note: 'Upcoming' },
        { to: '/gallery', label: 'Gallery', note: `${GALLERY.length} photos` },
      ],
    },
    {
      title: 'Work with us',
      links: [
        { to: '/partner', label: 'Sponsor', note: 'For companies' },
        { to: '/collaborate', label: 'Collaborate', note: 'Co-host, judge, mentor' },
        { to: '/careers', label: 'Join the crew', note: 'Help run events' },
        { to: '/contact', label: 'Contact', note: 'Email, phone, form' },
      ],
    },
    {
      title: 'Genesis',
      links: [
        { to: '/about', label: 'About', note: 'What we do' },
        { to: '/values', label: 'How we run events', note: `${NumberWord(RULES.length)} rule${RULES.length === 1 ? '' : 's'}` },
        { to: '/team', label: 'Team', note: `${TEAM.length} people` },
        { to: '/guide', label: 'Organiser guide', note: `${GUIDE_PUBLISHED.length} full articles` },
      ],
    },
  ],
}
