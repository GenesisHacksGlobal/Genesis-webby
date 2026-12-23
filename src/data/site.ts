import site from './site.json'
import eventsData from './events.json'
import team from './team.json'
import pune from './pune.json'
import media from './media.json'

/** Hackers Occupied Delhi, from site.json DELHI. */
export type DelhiEvent = {
  slug: string
  path: string
  name: string
  edition: string
  /** Start-of-sentence form, e.g. 'Late January 2027 (tentative)'. */
  when: string
  whenShort: string
  month: string
  /** Route stamp while the dates are unconfirmed, e.g. 'JAN ’27'. */
  stamp: string
  /** Day one as YYYY-MM-DD (IST); null until the dates are confirmed. */
  startDate: string | null
  datesConfirmed: boolean
  /** Length of the event; also the length of the story clock (EVENT_HOURS). */
  hours: number
  /** Computed from hours: '24 hours'. */
  format: string
  where: string
  venue: string
  tracks: string[]
  teams: number
  teamSize: string
  projectedRegistrations: string
}

export const BRAND = site.BRAND
export const CONTACT = site.CONTACT
export const DELHI: DelhiEvent = { ...site.DELHI, format: `${site.DELHI.hours} hours` }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** Two ISO timestamps → '22–23 August 2026', read from the dates as written (IST), so it is the same everywhere. */
function dateRange(startIso: string, endIso: string): string {
  const part = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
    return { y, m: MONTHS[m - 1], d }
  }
  const a = part(startIso)
  const b = part(endIso)
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`
  return a.d === b.d ? `${a.d} ${a.m} ${a.y}` : `${a.d}–${b.d} ${a.m} ${a.y}`
}

/** Hackers Occupied Pune: links from site.json; dates and venue from pune.json (the recap's own data). */
export const PUNE = {
  ...site.PUNE,
  when: dateRange(pune.details.startDate, pune.details.endDate),
  where: pune.details.location,
  shortWhere: pune.details.venueShort,
}
export const SOCIALS = site.SOCIALS
export const PARTNER_STEPS = site.PARTNER_STEPS
export const SPONSOR_OUTCOMES = site.SPONSOR_OUTCOMES
export const SITE_URL = site.SITE_URL

export type EventRow = (typeof eventsData.events)[number]
export const EVENTS: EventRow[] = eventsData.events
export const EVENT_CATEGORIES: string[] = eventsData.categories
export const EVENT_CITIES: string[] = eventsData.cities
export const EVENT_YEARS: string[] = eventsData.years
export const EVENT_ROLES: string[] = eventsData.roles
export const EVENT_TOTALS = eventsData.totals
/** In-person places with the Delhi NCR areas counted as one metro: 'Delhi NCR' first, then A to Z. */
export const METROS: string[] = eventsData.metros
/** How many cities the site claims: metros, so Delhi NCR counts once (EVENT_CITIES lists raw sheet names). */
export const CITY_COUNT = EVENT_TOTALS.metros
export const CITIES_LABEL = `Delhi NCR and ${EVENT_TOTALS.otherCities} other cities`

/** Floors n to a multiple of step: floorTo(21699, 10_000) = 20000. */
export const floorTo = (n: number, step: number) => Math.floor(n / step) * step
/** Floors n to a multiple of step and adds '+', in en-IN digits: atLeast(21699, 10_000) = '20,000+'. */
export const atLeast = (n: number, step: number) => `${floorTo(n, step).toLocaleString('en-IN')}+`

/**
 * Headline figures. participants and women: attendance totals from the team's event records
 * (site.json HEADLINE, as of asOf). registrations: a threshold the team has passed, also in
 * site.json. events: the archive count from the events sheet, exact so it always matches the
 * archive. Labels are computed from these; never type a figure twice.
 */
const H = site.HEADLINE
export const HEADLINE = {
  asOf: H.asOf,
  participants: H.participants,
  participantsLabel: atLeast(H.participants, 10_000),
  /** The number participantsLabel shows, for count-up animations that must end on the label. */
  participantsFloor: floorTo(H.participants, 10_000),
  women: H.women,
  womenShareLabel: `${Math.round((H.women / H.participants) * 100)}%`,
  registrations: H.registrations,
  registrationsLabel: atLeast(H.registrations, 10_000),
  /** The number registrationsLabel shows, for count-up animations that must end on the label. */
  registrationsFloor: floorTo(H.registrations, 10_000),
  registrationsNote: 'Registrations at events we ran or partnered on',
  events: EVENT_TOTALS.events,
  eventsLabel: String(EVENT_TOTALS.events),
}

/** Throws at module load, so a renamed or missing sheet row fails the build instead of shipping a gap. */
function must<T>(value: T | undefined, problem: string): T {
  if (value === undefined) throw new Error(`src/data/site.ts: ${problem}`)
  return value
}
const eventById = (id: string, what: string) =>
  must(EVENTS.find((e) => e.id === id), `${what}: no event with id "${id}" in events.json. Was the sheet row renamed?`)

const ROLE_LABELS: Record<string, string> = {
  Organised: 'Organised by Genesis',
  'Co-organised': 'Co-organised by Genesis',
  Partner: 'Event Partner',
}
/** How the site names Genesis's role at an event. Other sheet roles read as they are. */
export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role
}

export type ProofPlate = {
  id: string
  /** site.json `short`, else the sheet title. */
  name: string
  /** Sheet venue, plus the city unless the venue already names it. */
  venue: string
  city: string | null
  /** Sheet date string, e.g. '11–12 Apr 2026'. */
  date: string | null
  year: string | null
  /** Sheet role, e.g. 'Partner'. */
  role: string
  /** roleLabel(role), e.g. 'Event Partner'. */
  roleLabel: string
  own: boolean
  /** One figure from the sheet: the headcount, else the prize pool, else null. */
  fact: string | null
}

/** Adds the city unless the venue already names it by its last word: 'Bennett University, Greater Noida', but 'IIT Delhi' (New Delhi). */
const placeOf = (venue: string | null, city: string | null) =>
  !venue ? (city ?? '') : !city || venue.includes(city.split(' ').pop()!) ? venue : `${venue}, ${city}`

/** A bare headcount gets its noun ('52' → '52 participants'); a prize gets 'prize pool'. Never invents a figure. */
function factOf(e: EventRow): string | null {
  if (e.participants) return /^[\d,]+\+?$/.test(e.participants) ? `${e.participants} participants` : e.participants
  if (e.prize) return /prize/i.test(e.prize) ? e.prize : `${e.prize} prize pool`
  return null
}

const PROOF_REFS: Array<{ id: string; short?: string }> = site.PROOF_EVENTS
/** Proof plates: the events site.json PROOF_EVENTS names, read from the events sheet by id. */
export const PROOF_EVENTS: ProofPlate[] = PROOF_REFS.map(({ id, short }) => {
  const e = eventById(id, 'PROOF_EVENTS')
  return {
    id,
    name: short ?? e.title,
    venue: placeOf(e.venue, e.city),
    city: e.city,
    date: e.date,
    year: e.year,
    role: e.role,
    roleLabel: roleLabel(e.role),
    own: e.own,
    fact: factOf(e),
  }
})

/** The newest dated archive event Genesis partnered on rather than ran (EVENTS is sorted newest first). */
export const LATEST_PARTNER_EVENT: EventRow = must(EVENTS.find((e) => !e.own && e.iso), 'no dated partner event in events.json')
/** Hackers Occupied Pune's row in the events sheet (participants, prize) for the Pune recap. */
export const PUNE_EVENT: EventRow = eventById('hackers-occupied-pune', 'PUNE_EVENT')

export const TEAM = team
export const PUNE_DETAILS = pune.details
export const PUNE_FACTS = pune.facts
export type ActivityCategory = { label: string; color: string; bg: string; border: string }
export const PUNE_CATEGORIES = pune.categories as Record<string, ActivityCategory>
export type Activity = (typeof pune.schedule)[number]
export const PUNE_SCHEDULE: Activity[] = pune.schedule

export type Photo = (typeof media.gallery)[number]
/** The curated gallery grid. routes.ts counts it for the menu note. */
export const GALLERY: Photo[] = media.gallery
export const PUNE_STORY: Photo[] = media.story
export const GROUP_PHOTO: Photo = media.group

/** Any photo by file name: the grid, plus media.json offGrid (near-duplicates of GROUP_PHOTO that pages may use but the grid leaves out). */
export const photo = (file: string): Photo =>
  must([...media.gallery, ...media.offGrid].find((p) => p.file === file), `photo: no "${file}" in media.json`)
/** A photo's date without the event name, for pages that should not lead with Pune. */
export const shotDate = (p: Photo) => p.meta.replace(/^Pune\s*·\s*/, '')

/** One line per Delhi track. The track list itself is DELHI.tracks (site.json); a track without a line fails the build. */
const TRACK_LINES: Record<string, string> = {
  AI: 'Models, agents and tools that do real work.',
  Web3: 'Chains, wallets and on-chain apps people can use.',
  FinTech: 'Payments, credit and money tools built for India.',
  Agro: 'Tech for farms, supply chains and food.',
  Healthcare: 'Care, diagnostics and access to health services.',
  Cybersecurity: 'Defence, privacy and security tooling.',
}
export const DELHI_TRACKS = DELHI.tracks.map((name) => ({ name, line: must(TRACK_LINES[name], `DELHI_TRACKS: no line for the track "${name}"`) }))

/**
 * The story clock: the home page and the page-transition curtain narrate one hackathon weekend.
 * Hour zero is Saturday 09:00 IST and the clock runs as long as the next event (DELHI.hours).
 */
export const EVENT_HOURS = DELHI.hours
const pad2 = (n: number) => String(n).padStart(2, '0')
/** Hour → 'T+06:00'. Fractions become minutes: clockStamp(23.5) = 'T+23:30'. */
export function clockStamp(hour: number): string {
  const m = Math.round(Math.abs(hour) * 60)
  return `T${hour < 0 ? '−' : '+'}${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`
}
const WEEK = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
/** Hour → 24-hour wall time from Sat 09:00: wallTime(6) = 'Sat 15:00', wallTime(18) = 'Sun 03:00'. */
export function wallTime(hour: number): string {
  const m = 9 * 60 + Math.round(hour * 60)
  const day = Math.floor(m / 1440)
  const t = m - day * 1440
  return `${WEEK[((day % 7) + 7) % 7]} ${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`
}
/** Hour → 'T+06:00 · Sat 15:00'. */
export function clockLabel(hour: number): string {
  return `${clockStamp(hour)} · ${wallTime(hour)}`
}

/** The sponsor's timeline for the next event ("Know the hour you meet them"), on the story clock. */
export const CALL_SHEET = [
  { hour: 0, moment: 'Kickoff', outcome: 'Reach', line: 'Your brand opens the weekend.' },
  { hour: 2, moment: 'Workshop', outcome: 'Adoption', line: 'Teach your SDK while ideas form.' },
  { hour: 8, moment: 'Office hours', outcome: 'Adoption', line: 'Unblock teams on your stack.' },
  { hour: 18, moment: 'Night shift', outcome: 'Reach', line: 'Teams are still building at 3 a.m. Sponsors who show up then have the room to themselves.' },
  { hour: 22, moment: 'Judging', outcome: 'Talent', line: 'See who builds under pressure.' },
  { hour: EVENT_HOURS, moment: 'Shortlist', outcome: 'Talent', line: 'Leave with a shortlist of builders you watched work.' },
]
for (const c of CALL_SHEET)
  if (!(c.hour >= 0 && c.hour <= EVENT_HOURS)) throw new Error(`src/data/site.ts: CALL_SHEET "${c.moment}" at hour ${c.hour} is off the ${EVENT_HOURS}-hour clock`)

export const CAREER_AREAS = [
  {
    value: 'Event operations',
    title: 'Event operations',
    line: 'Venues, run of show, check-in, food, Wi-Fi and the hundred small things that make a hackathon work on the day.',
    youWill: ['Plan schedules and floor layouts', 'Run check-in and help desks', 'Keep the event on time'],
  },
  {
    value: 'Partnerships',
    title: 'Partnerships',
    line: 'Find sponsors, write proposals and look after partners before, during and after an event.',
    youWill: ['Research companies that fit an event', 'Draft proposals and follow up', "Be the sponsor's contact on the day"],
  },
  {
    value: 'Design',
    title: 'Design',
    line: 'Event identities, posters, decks, stage graphics and the website you are on.',
    youWill: ['Design event branding', 'Make social and print assets', 'Work on genesishacks.com'],
  },
  {
    value: 'Engineering',
    title: 'Engineering',
    line: 'Internal tools like the certificate download, the forms that reach our team, and this website.',
    youWill: ['Build and fix internal tools', 'Ship website features', 'Keep forms and data safe'],
  },
  {
    value: 'Community and campus',
    title: 'Community and campus',
    line: 'Bring builders from your college to events and help first-timers find a team.',
    youWill: ['Share events on your campus', 'Help run meetups', 'Welcome first-time hackers'],
  },
]

/** Days until the Delhi start date, counted in IST; null while DELHI.startDate is null. */
export function daysToDelhi(now = new Date()): number | null {
  if (!DELHI.startDate) return null
  const start = new Date(`${DELHI.startDate}T09:00:00+05:30`).getTime()
  return Math.max(0, Math.ceil((start - now.getTime()) / 86_400_000))
}

/**
 * Everyone who has put their name on a Genesis weekend, billed like a festival poster.
 * Names only: logos stay off the site until each brand approves its mark.
 * Source: the organisation list shared on 2026-11-18, deduplicated and cleaned.
 */
export type BillTier = { id: string; label: string; size: 'xl' | 'l' | 'm' | 's'; names: string[] }
export const LINEUP: BillTier[] = [
  {
    id: 'headliners',
    label: 'Headlining',
    size: 'xl',
    names: ['YouTube', 'GitHub', 'Microsoft Azure', 'Salesforce', 'Accenture', 'TCS', 'Thoughtworks', 'Paytm', 'Vercel', 'Red Bull', 'Monster Energy', 'Physics Wallah', 'GeeksforGeeks', 'MLH', 'Unstop', 'Market Mafia', 'Logitech', 'Build with Gemini', 'AI Impact Summit 2026 · MeitY'],
  },
  {
    id: 'tools',
    label: 'Tools, AI & platforms',
    size: 'l',
    names: ['FlutterFlow', 'GenSpark', 'Julep AI', 'Duality AI', 'Orkes', 'KodeMaster AI', 'GoAvo.ai', 'agentloop.co', 'RunAnywhere', 'Opencode', 'Masters Union', 'Commudle', 'Devnovate', 'EventEye', 'Endless Domains', 'Interview Buddy', 'Squareboat', 'Softmart Solutions', 'APPWARS Technologies', 'Reskilll', 'UptoSkills', 'Growbinar', 'Maximally', 'HackBase', 'LinkedOut', 'Last3Feet', 'TechLeads', 'SoarX', 'The Legal Capital', 'Crest'],
  },
  {
    id: 'web3',
    label: 'Web3',
    size: 'l',
    names: ['Algorand', 'Monad Foundation', 'EigenLayer', 'Wormhole', 'TON', 'Stellar', 'OpenBuild', 'Chain Chapter', 'BlockOn Ventures & Web3preneur', 'Hyderabad DAO', 'Lucknow DAOs', 'PuneDAO', 'Web3 Mumbai', 'NodeZer0'],
  },
  {
    id: 'backers',
    label: 'Backers & accelerators',
    size: 'm',
    names: ['eChai Ventures', 'Nebula Accelerator', 'FundNexus', 'Build Club', 'Builder Base Community', 'NYDC 2026', 'Digital India Hackathon'],
  },
  {
    id: 'communities',
    label: 'Communities',
    size: 'm',
    names: ['Geek Room', 'GDG New Delhi', 'GDG Ranchi', 'GDG MIET', 'DezHub India', 'HackCulture', 'HackHalt', 'Hackshastra', 'HackLoop', 'HackTropica', 'Hack4Bihar', 'Hack4Good', 'Tech4Hack', 'DevHive', 'DevSphere India', 'DevXpanse', 'DevXSphere', 'Code Rangers', 'CodeCap', 'CodeGeeks', 'Code Veda', 'Singularity', 'Aya Community', 'AIDN Pune', 'bits&bytes', 'Nerds Room', 'Ignite Room', 'theDevArmy', 'TechTribe Connect', 'TechVerse Nexus', 'Tech Verse', 'Tech Masters', 'Tech Illumination', 'TechDome', 'Techera', 'The Elites', 'SynergiX', 'Webyte', 'GSoC Innovators Club', 'AARVAK', 'ADC', 'The Student Spot'],
  },
  {
    id: 'clubs',
    label: 'Campus chapters & clubs',
    size: 's',
    names: ['GDG on Campus IIT Delhi', 'GDG on Campus IGDTUW', 'GDG on Campus ABESEC', 'GDG on Campus NIT Rourkela', 'Geek Room ADGIPS', 'Geek Room JIMS-EMTC', 'IEEE USAR', 'IEEE WIE USAR', 'CSI Bennett University', 'ISTE CGC University', 'TCET ACM SIGAI', 'TCET ACM SIGITE', 'Creative Computing Society, Thapar', 'CST Club, VGU', 'TechTatva & CodeChef CU', 'Abhyudaya Club, GL Bajaj', 'Hashtag, JIMS-EMTC', 'Intellia, MIET', 'Hacknovate, ABESIT', 'HackJKLU', 'AceHack, UEM Jaipur', 'Elysian, EDC', 'EDC, JSS University', 'TISEC, VIPS-TC', 'E-Cell, Vijaybhoomi University', 'Student Activity Center, NIT Rourkela'],
  },
  {
    id: 'campuses',
    label: 'Campuses',
    size: 'm',
    names: ['IIT Delhi', 'IIIT Delhi', 'University of Delhi', 'NIT Rourkela', 'NIT Goa', 'Thapar Institute', 'Bennett University', 'Chandigarh University', 'CGC University, Mohali', 'Manipal University Jaipur', 'VIT Bhopal University', 'SRM Delhi-NCR', 'IGDTUW', 'USAR, GGSIPU', 'JSS University, Noida', 'ABES Engineering College', 'ABES Institute of Technology', 'GL Bajaj', 'MIET Meerut', 'JIMS-EMTC', 'VIPS-TC', 'Inderprastha Engineering College', 'HMR Institute', 'Dronacharya Group of Institutions', 'GTBIT', 'Trinity Institute', 'Bharati Vidyapeeth', 'BVEST', 'Thakur College of Engineering', 'Vishwakarma Institute of Technology, Pune', 'Vijaybhoomi University', 'Vivekananda Global University', 'UEM Jaipur', 'Sarala Birla University', 'Aravali College', 'Asansol Engineering College', 'Polaris School of Technology'],
  },
  {
    id: 'perks',
    label: 'Fuel, travel & friends',
    size: 's',
    names: ['Cornitos', 'AbhiBus', 'AllTrip', 'Chic Avenue', 'Exposure Explorers', 'Merajs Creative', 'Advertising Point Line', 'CU Content', 'Politics Personal', 'Legacy Search'],
  },
]
export const LINEUP_TOTAL = LINEUP.reduce((n, t) => n + t.names.length, 0)

/**
 * Example sponsorship packages for the partner page. Deliverables come from SPONSOR_OUTCOMES,
 * DELHI_TRACKS and CALL_SHEET copy; nothing here is a promise beyond what the site already says.
 * `from` is a price anchor such as '₹X': leave it null until the team approves a figure, and the
 * page shows "Pricing shared on request" instead.
 */
export type PartnerPackage = { id: string; name: string; fit: string; deliverables: string[]; from: string | null }
export const PARTNER_PACKAGES: PartnerPackage[] = [
  {
    id: 'title',
    name: 'Title',
    fit: 'One brand on the whole weekend, for reach and hiring together.',
    deliverables: [
      'Title sponsorship of the event',
      'Your brand opens the weekend at kickoff',
      'A seat on the judging panel and mentors on the floor',
      'A hiring challenge, and a shortlist from the winning teams',
    ],
    from: null,
  },
  {
    id: 'track',
    name: 'Track',
    fit: 'Own one problem space and get your API, SDK or chain used in real projects.',
    deliverables: [
      'Your own track: you set the problem',
      'Sponsor bounties for the best builds on your stack',
      'Office hours with your team while teams build',
      'Judge the finalists and meet the teams who built for it',
    ],
    from: null,
  },
  {
    id: 'booth',
    name: 'Booth and workshop',
    fit: 'A lighter way in: be in the room and teach your tools.',
    deliverables: [
      'A booth or demo table at the venue',
      'A workshop on day one, while ideas form',
      'Swag and credits handed to builders',
    ],
    from: null,
  },
]

/**
 * DATA SLOT: sponsor quotes or measured outcomes, shown on /partner once filled.
 * Only add a quote the sponsor has approved in writing, with a real name and company.
 * Example shape: { quote: '…', name: 'Full name', role: 'Job title', company: 'Company', outcome: 'e.g. 40 submissions used our API' }
 */
export type SponsorQuote = { quote: string; name: string; role: string; company: string; outcome?: string }
export const SPONSOR_QUOTES: SponsorQuote[] = []

/**
 * DATA SLOT: the Delhi '27 sponsor prospectus. Put the PDF in public/ (e.g. '/genesis-delhi-2027-prospectus.pdf')
 * and set the path here; the partner page shows a download link only when this is set.
 */
export const PROSPECTUS_URL: string | null = null
