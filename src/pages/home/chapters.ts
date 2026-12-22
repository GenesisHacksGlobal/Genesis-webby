import { EVENT_HOURS, clockLabel, clockStamp, wallTime } from '../../data/site'

/**
 * The home page tells one hackathon weekend on the story clock: EVENT_HOURS long, with hour zero
 * at Saturday 09:00 IST (src/data/site.ts). Each chapter sits at an hour on that clock. Every stamp
 * the page prints (data-hour, mastheads, HUD lines, kickers and the scroll clock) is computed from
 * this list through clockStamp, wallTime and clockLabel, so the page never types a time.
 *
 * The hours up to the 3 a.m. chapter keep their place on the clock (it stays at Sun 03:00); the
 * last four chapters fill the hours that are left.
 */
const LIST = [
  { id: 'hero', name: 'Hour zero', hour: 0 },
  { id: 'words', name: 'Three words', hour: 0.7 },
  { id: 'weekend', name: 'The weekend', hour: 1.5 },
  { id: 'headcount', name: 'Headcount', hour: 6 },
  { id: 'rooms', name: 'Rooms', hour: 12 },
  { id: 'night', name: '3 a.m.', hour: 18 },
  { id: 'sponsors', name: 'For sponsors', hour: 20 },
  { id: 'lineup', name: 'The lineup', hour: 21 },
  { id: 'builders', name: 'For builders', hour: 22 },
  { id: 'demo', name: 'Demo', hour: EVENT_HOURS },
] as const

export type ChapterId = (typeof LIST)[number]['id']
export type Chapter = {
  id: ChapterId
  /** The name the scroll clock shows (data-chapter). */
  name: string
  /** Hour on the story clock (data-hour). */
  hour: number
  /** Two-digit chapter number in page order, '00' for hour zero: the "No. 04" on a masthead. */
  no: string
}

export const CHAPTERS: Chapter[] = LIST.map((c, i) => ({ ...c, no: String(i).padStart(2, '0') }))
export const CHAPTER = Object.fromEntries(CHAPTERS.map((c) => [c.id, c])) as Record<ChapterId, Chapter>

// The clock only runs forward, and only inside the event: a bad hour fails the build.
CHAPTERS.forEach((c, i) => {
  if (!(c.hour >= 0 && c.hour <= EVENT_HOURS)) throw new Error(`src/pages/home/chapters.ts: "${c.name}" at hour ${c.hour} is off the ${EVENT_HOURS}-hour clock`)
  const prev = CHAPTERS[i - 1]
  if (prev && !(c.hour > prev.hour)) throw new Error(`src/pages/home/chapters.ts: "${c.name}" (hour ${c.hour}) must come after "${prev.name}" (hour ${prev.hour})`)
})

/** The 3 a.m. hour: the night edition, the story's night plate and the circled row of the call sheet. */
export const NIGHT_HOUR = CHAPTER.night.hour
// The chapter is called "3 a.m." and the copy around it says so, so the hour must be 03:00.
if (!wallTime(NIGHT_HOUR).endsWith(' 03:00')) throw new Error(`src/pages/home/chapters.ts: the "3 a.m." chapter is at hour ${NIGHT_HOUR}, which is ${wallTime(NIGHT_HOUR)} on the story clock`)

/** The story's mentoring rounds, between two chapters: Sat 18:00 on the story clock. */
export const ROUNDS_HOUR = 9

/** 'T+00:42 · Three words · Sat 09:42' */
export const namedStamp = (c: Chapter) => `${clockStamp(c.hour)} · ${c.name} · ${wallTime(c.hour)}`
/** 'No. 07 · The lineup · T+21:00 · Sun 06:00' */
export const kicker = (c: Chapter) => `No. ${c.no} · ${c.name} · ${clockLabel(c.hour)}`
