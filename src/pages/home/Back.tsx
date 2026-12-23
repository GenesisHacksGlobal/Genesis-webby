import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/ui/Button'
import { Floorplan } from '../../components/ui/Floorplan'
import { InkPhoto } from '../../components/ui/InkPhoto'
import { LiveCount } from '../../components/ui/LiveCount'
import {
  CALL_SHEET, CITIES_LABEL, CITY_COUNT, CONTACT, DELHI, EVENTS, EVENT_HOURS, EVENT_TOTALS, HEADLINE, LINEUP, LINEUP_TOTAL, METROS, PARTNER_STEPS,
  PROOF_EVENTS, PUNE, PUNE_DETAILS, PUNE_EVENT, PUNE_SCHEDULE, SOCIALS, SPONSOR_OUTCOMES, TEAM, clockLabel, daysToDelhi, photo, shotDate, wallTime,
} from '../../data/site'
import { CHAPTER, NIGHT_HOUR, kicker, type Chapter } from './chapters'
import './Back.css'

/**
 * The second half of the home page is printed matter from the weekend, in the same ink, paper
 * and vermilion as the story above it: a ledger, architectural plates, a night edition of a
 * newspaper, a production call sheet, a festival-poster lineup of partners, an admission ticket and a roll of credits.
 * Every figure, date and venue is read from src/data; every time comes from chapters.ts.
 */

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI']
const pad2 = (n: number) => String(n).padStart(2, '0')
/** Throws at module load, so data that no longer fits the page fails the build instead of shipping a gap. */
function fail(problem: string): never {
  throw new Error(`src/pages/home/Back.tsx: ${problem}`)
}
if (PROOF_EVENTS.length > ROMAN.length) fail(`${PROOF_EVENTS.length} proof plates, but only ${ROMAN.length} plate numerals`)

/** In-person events per place, with the six Delhi NCR areas counted once as 'Delhi NCR' (each event's metro). */
const PLACE_COUNTS = (() => {
  const n: Record<string, number> = {}
  EVENTS.forEach((e) => {
    if (e.metro && e.metro !== 'Online') n[e.metro] = (n[e.metro] || 0) + 1
  })
  return Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
})()
// The ledger says CITY_COUNT cities; the list of places under it must be the same places.
if (PLACE_COUNTS.length !== CITY_COUNT) fail(`"Where the ink went" lists ${PLACE_COUNTS.length} places, but CITY_COUNT is ${CITY_COUNT}`)

/** The year of the earliest dated event in the archive: 'since 2024'. */
const FIRST_YEAR = Math.min(...EVENTS.map((e) => Number(e.year)).filter((y) => y > 0))

const FORMAT_ROWS = (() => {
  const n: Record<string, number> = {}
  EVENTS.forEach((e) => (n[e.category] = (n[e.category] || 0) + 1))
  const named: Array<[string, string]> = [
    ['Hackathon', 'Hackathons'],
    ['Meetup / Talk', 'Meetups and talks'],
    ['Workshop', 'Workshops'],
    ['Ideathon', 'Ideathons'],
  ]
  const rows = named.filter(([k]) => n[k]).map(([k, label]) => [label, n[k]] as [string, number])
  const other = Object.entries(n).filter(([k]) => !named.some(([m]) => m === k)).reduce((s, [, v]) => s + v, 0)
  if (other) rows.push(['Other formats', other])
  return rows
})()

/** A torn paper edge, drawn in the colour of the section it belongs to. */
export function TornEdge({ seed = 1 }: { seed?: number }) {
  const d = useMemo(() => {
    let s = seed * 9301 + 49297
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
    let path = 'M0,12'
    for (let x = 0; x <= 100; x += 0.8 + rnd() * 1.6) path += ` L${x.toFixed(2)},${(3 + rnd() * 6 + (rnd() > 0.86 ? -2.5 : 0)).toFixed(2)}`
    return `${path} L100,${(3 + rnd() * 5).toFixed(2)} L100,12 Z`
  }, [seed])
  return (
    <svg className="torn" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

/** A section's masthead: its chapter number, a name and its time on the story clock. */
function Masthead({ c, name = c.name }: { c: Chapter; name?: string }) {
  return (
    <header className="pmast">
      <span className="mono">No. {c.no}</span>
      <span className="mono pmast__name">{name}</span>
      <span className="mono">{clockLabel(c.hour)}</span>
    </header>
  )
}

/* ---------------------------------------------------------------- 03 the tally */
/** The tally figure: one hand-drawn mark for every ten builders (backFx.ts draws them), the women's share first, in red. */
const MARKS = HEADLINE.participantsFloor / 10
const TALLY_LABEL = `${MARKS.toLocaleString('en-IN')} hand-drawn tally marks, one for every ten builders: ${HEADLINE.participantsLabel} builders. The first ${HEADLINE.womenShareLabel} of the marks, for women, are drawn in red.`
/** The rest of the headcount, rounded like womenShareLabel. */
const REST_SHARE_LABEL = `${Math.round((1 - HEADLINE.women / HEADLINE.participants) * 100)}%`

export function Tally() {
  const ledger: Array<[string, string]> = [
    ['Participants', HEADLINE.participantsLabel],
    ['Events', HEADLINE.eventsLabel],
    ['Cities', String(CITY_COUNT)],
    ['Women among builders', HEADLINE.womenShareLabel],
  ]
  return (
    <section className="tally theme-paper" data-theme="paper" data-chapter={CHAPTER.headcount.name} data-hour={CHAPTER.headcount.hour} aria-labelledby="tally-title">
      <div className="wrap">
        <Masthead c={CHAPTER.headcount} name="The tally" />
        <div className="prule" data-fx="rule" />
        <div className="tally__grid">
          <div className="tally__lead">
            <h2 id="tally-title" className="tally__title display" data-fx="lines">
              We kept <em className="serif">count.</em>
            </h2>
            <LiveCount value={HEADLINE.registrationsFloor} label={HEADLINE.registrationsNote} />
          </div>
          <div className="ledger">
            <p className="ledger__head mono">Ledger · to date</p>
            <dl>
              {ledger.map(([k, v]) => (
                <div key={k} className="ledger__row">
                  <dt>{k}</dt>
                  <span className="ledger__dots" aria-hidden="true" />
                  <dd className="display">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="ledger__note serif">From our event records, as of {HEADLINE.asOf}.</p>
          </div>
        </div>
        <figure className="tallyfig">
          <canvas className="tallyfig__canvas" role="img" aria-label={TALLY_LABEL} />
          <figcaption className="tallyfig__cap">
            <span className="mono">Fig. 1</span>
            <span className="serif">Each mark is ten builders.</span>
            <span className="mono">
              <i className="sw sw--spot" /> Women · {HEADLINE.womenShareLabel} <i className="sw" /> Everyone else · {REST_SHARE_LABEL}
            </span>
          </figcaption>
        </figure>
        <div className="where">
          <h3 className="where__head mono">Where the ink went · events by city</h3>
          <ol className="where__list">
            {PLACE_COUNTS.map(([c, n]) => (
              <li key={c}>
                <span>{c}</span>
                <span className="where__dots" aria-hidden="true" />
                <span className="mono">{pad2(n)}</span>
              </li>
            ))}
          </ol>
          <Link to="/events" className="plink serif">
            Browse every event in the archive →
          </Link>
        </div>
      </div>
    </section>
  )
}

/* -------------------------------------------------------------- 04 the plates */
function ScaleBar() {
  return (
    <svg className="plate__scale" viewBox="0 0 120 22" aria-hidden="true">
      <path d="M2 14 H118" />
      {[2, 31.5, 61, 90.5, 118].map((x) => (
        <path key={x} d={`M${x} 9 V19`} />
      ))}
      <rect x="2" y="12" width="29.5" height="4" />
      <rect x="61" y="12" width="29.5" height="4" />
      <text x="2" y="7">0</text>
      <text x="108" y="7">10 m</text>
    </svg>
  )
}

function North() {
  return (
    <svg className="plate__north" viewBox="0 0 30 40" aria-hidden="true">
      <path d="M15 4 L22 30 L15 24 L8 30 Z" />
      <path className="fill" d="M15 4 L15 24 L8 30 Z" />
      <text x="15" y="39">N</text>
    </svg>
  )
}

export function Plates() {
  return (
    <section className="plates theme-paper" data-theme="paper" data-chapter={CHAPTER.rooms.name} data-hour={CHAPTER.rooms.hour} aria-labelledby="plates-title">
      <div className="plates__track">
        <div className="plates__intro">
          <Masthead c={CHAPTER.rooms} />
          <h2 id="plates-title" className="plates__title display" data-fx="lines">
            Rooms nobody <em className="serif">expected.</em>
          </h2>
          <p className="lead">Lecture halls, labs, a Google office. Each plate is stamped with the role Genesis played there.</p>
          <p className="plates__hint mono" aria-hidden="true">
            Plates I–{ROMAN[PROOF_EVENTS.length - 1]}, keep scrolling →
          </p>
        </div>
        {PROOF_EVENTS.map((p, i) => (
          <article key={p.id} className="plate">
            <div className="plate__frame">
              <header className="plate__top mono">
                <span>Plate {ROMAN[i]}</span>
                <span>Plan of the room</span>
              </header>
              <div className="plate__plan">
                <Floorplan seed={i + 3} fx={false} />
                <ScaleBar />
                <North />
              </div>
              <div className="plate__cart">
                <h3 className="plate__name display">{p.name}</h3>
                <p className="plate__venue serif">{p.venue}</p>
                {p.date && <p className="plate__date mono">{p.date}</p>}
                {p.fact && <p className="plate__fact mono">{p.fact}</p>}
              </div>
              <span className="stamp mono">
                <span className="sr-only">Genesis role: </span>
                {p.roleLabel}
              </span>
            </div>
          </article>
        ))}
        <Link to="/events" className="plate plate--index" data-cursor="Archive">
          <div className="plate__frame">
            <header className="plate__top mono">
              <span>Index</span>
              <span>All plates</span>
            </header>
            <p className="plate__big display">
              {EVENT_TOTALS.events}
              <span className="serif"> rooms so far</span>
            </p>
            <p className="plate__fact mono">
              {CITY_COUNT} cities · {EVENT_TOTALS.hackathons} hackathons · open the archive →
            </p>
          </div>
        </Link>
      </div>
    </section>
  )
}

/* --------------------------------------------------------- 05 the night edition */
const NIGHT_PHOTO = photo('dsc09631')
/** The edition's hour as the Pune schedule writes it: '03:00'. */
const NIGHT_TIME = wallTime(NIGHT_HOUR).split(' ')[1]
/** What the Pune schedule had on at that hour of the second day ('HH:MM' strings compare in order). */
const PUNE_NIGHT = PUNE_SCHEDULE.filter((a) => a.dayNum === 2 && a.startTime <= NIGHT_TIME && a.endTime > NIGHT_TIME)
const NIGHT_HACKING = PUNE_NIGHT.find((a) => a.type === 'Hacking') ?? fail(`the Pune schedule has no hacking period at ${NIGHT_TIME}`)
const NIGHT_ACTIVITY = PUNE_NIGHT.find((a) => a.type !== 'Hacking') ?? fail(`the Pune schedule has no activity at ${NIGHT_TIME}`)
/** The sheet's '102 participants incl. 25 content creators', written out for a sentence. */
const PUNE_PEOPLE = (PUNE_EVENT.participants ?? fail('Hackers Occupied Pune has no participants in the events sheet')).replace(' incl. ', ', including ')
if (!PUNE_EVENT.prize) fail('Hackers Occupied Pune has no prize in the events sheet')
/** The deadline as written in pune.json (IST), so it reads the same in every time zone: '10:00'. */
const PUNE_DEADLINE = PUNE_DETAILS.submissionDeadline.slice(11, 16)

/** DELHI.when inside a line: a leading 'Late' or 'Mid' goes lower-case, a month name keeps its capital. */
const DELHI_WHEN = DELHI.when.startsWith(DELHI.month) ? DELHI.when : DELHI.when.charAt(0).toLowerCase() + DELHI.when.slice(1)

/**
 * Days to the Delhi start date, or null while there is no date. Read after mount: a pre-rendered
 * page must not depend on the day it was built.
 */
function useDaysToDelhi() {
  const [days, setDays] = useState<number | null>(null)
  useEffect(() => setDays(daysToDelhi()), [])
  return days
}

export function Edition() {
  const days = useDaysToDelhi()
  return (
    <section className="edition theme-ink" data-theme="ink" data-chapter={CHAPTER.night.name} data-hour={CHAPTER.night.hour} aria-labelledby="edition-title">
      <TornEdge seed={5} />
      <div className="edition__desk wrap">
        <p className="edition__over mono">
          No. {CHAPTER.night.no} · {clockLabel(NIGHT_HOUR)} · Somebody left this on the desk
        </p>
        <article className="paper">
          <header className="paper__mast">
            <p className="paper__ear mono">
              Vol. 1 · No. {NIGHT_HOUR}
              <br />
              {wallTime(NIGHT_HOUR).replace(' ', ', ')}
            </p>
            <p className="paper__name">The 3 a.m. Edition</p>
            <p className="paper__ear paper__ear--r mono">
              Printed while
              <br />
              the room built
            </p>
          </header>
          <div className="paper__rule" />
          <h2 id="edition-title" className="paper__headline display">
            Nobody remembers the{' '}
            <span className="strike">
              polite
              <span className="strike__line" aria-hidden="true" />
            </span>{' '}
            hackathons.
          </h2>
          <p className="paper__dek serif">So we occupy cities.</p>
          <div className="paper__cols">
            <div className="paper__lead">
              <figure>
                <InkPhoto file={NIGHT_PHOTO.file} className="paper__photo" fx={false} />
                <figcaption className="mono">{NIGHT_PHOTO.caption}. The night shift, as it happened.</figcaption>
              </figure>
              {/* The news story: what the Pune schedule had on at 3 a.m., in the schedule's own words, in the present tense of a paper printed that night. */}
              <h3 className="paper__kicker paper__kicker--story display">
                {PUNE.name}, {NIGHT_TIME}
              </h3>
              <p className="paper__story">
                <span className="paper__dateline mono">
                  {PUNE.shortWhere}, {shotDate(NIGHT_PHOTO)}.
                </span>{' '}
                On the schedule: {NIGHT_ACTIVITY.activity}. {NIGHT_ACTIVITY.notes}. {NIGHT_HACKING.activity} runs to {NIGHT_HACKING.endTime}, and final submissions are due at{' '}
                {PUNE_DEADLINE}. The event has {PUNE_PEOPLE}. The prize pool is {PUNE_EVENT.prize}.
              </p>
            </div>
            <div className="paper__col">
              <h3 className="paper__kicker display">{EVENT_TOTALS.events} events since {FIRST_YEAR}</h3>
              <p className="paper__body">
                Hackathons, meetups, workshops and speaker sessions: {EVENT_TOTALS.events} of them across {CITIES_LABEL} since {FIRST_YEAR}. Some ran overnight. Most ran on someone else’s campus.
              </p>
              <table className="paper__table">
                <caption className="mono">Events by format</caption>
                <tbody>
                  {FORMAT_ROWS.map(([k, n]) => (
                    <tr key={k}>
                      <th scope="row">{k}</th>
                      <td className="mono">{pad2(n)}</td>
                    </tr>
                  ))}
                  <tr className="paper__total">
                    <th scope="row">All events</th>
                    <td className="mono">{EVENT_TOTALS.events}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <aside className="paper__box">
              <p className="mono">Next stop</p>
              <p className="paper__city display">Delhi</p>
              {DELHI.datesConfirmed && days !== null ? (
                <p className="paper__count">
                  <span className="display">{days}</span>
                  <span className="mono">days to go</span>
                </p>
              ) : (
                <p className="paper__count paper__count--when">
                  <span className="display" aria-hidden="true">
                    {DELHI.month.slice(0, 3)}
                  </span>
                  <span className="mono">
                    {DELHI_WHEN}
                    {!DELHI.datesConfirmed && (
                      <>
                        <br />
                        dates announced soon
                      </>
                    )}
                  </span>
                </p>
              )}
              <ul className="paper__facts mono">
                <li>{DELHI.where}</li>
                <li>{DELHI.teams} teams</li>
                <li>{DELHI.tracks.length} tracks</li>
                <li>{DELHI.projectedRegistrations} registrations (projection)</li>
              </ul>
              <Link to={DELHI.path} className="plink serif">
                Read on: Delhi →
              </Link>
            </aside>
          </div>
          <footer className="paper__foot mono">
            <span>
              So far: {EVENT_TOTALS.events} events · {EVENT_TOTALS.hackathons} hackathons · {CITY_COUNT} cities
            </span>
            <Link to="/events">Continued in the archive →</Link>
          </footer>
        </article>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------- 06 the call sheet */
/** The calendar days the call sheet covers, from its first row to its last: 'Sat', 'Sun'. */
const SHEET_DAYS = [...new Set(CALL_SHEET.map((c) => wallTime(c.hour).split(' ')[0]))]
/** The length of the first call, as the partner steps give it: 'One call, 30 minutes.' */
const CALL_MINUTES = PARTNER_STEPS.map((s) => /One call, (\d+) minutes/.exec(s.line)?.[1]).find(Boolean) ?? fail('PARTNER_STEPS no longer gives the length of the first call')
// The circled row is the 3 a.m. row; without it the ring and the margin note would have nowhere to go.
if (!CALL_SHEET.some((c) => c.hour === NIGHT_HOUR)) fail(`CALL_SHEET has no row at hour ${NIGHT_HOUR}`)

export function CallSheetDoc() {
  return (
    <section className="callsheet theme-paper" data-theme="paper" data-chapter={CHAPTER.sponsors.name} data-hour={CHAPTER.sponsors.hour} aria-labelledby="callsheet-title">
      <TornEdge seed={9} />
      <div className="wrap">
        <Masthead c={CHAPTER.sponsors} />
        <div className="prule" data-fx="rule" />
        <header className="callsheet__head">
          <h2 id="callsheet-title" className="callsheet__title display" data-fx="lines">
            Know the hour you <em className="serif">meet them.</em>
          </h2>
          <p className="lead" data-fx="fade">
            What happens at each hour, and what your team gets from it.
          </p>
        </header>
        <div className="doc">
          <div className="doc__top">
            <div>
              <p className="mono">Production</p>
              <p>A Genesis hackathon</p>
            </div>
            <div>
              <p className="mono">Days</p>
              <p>
                {SHEET_DAYS.map((_, i) => i + 1).join(' and ')} of {SHEET_DAYS.length}
              </p>
            </div>
            <div>
              <p className="mono">Crew call</p>
              <p>Sponsors</p>
            </div>
            <p className="doc__title display">Call sheet</p>
          </div>
          <table className="doc__table">
            <caption className="sr-only">Sponsor call sheet: what happens at each hour of the event, and what you get</caption>
            <thead>
              <tr>
                <th scope="col" className="mono">Time</th>
                <th scope="col" className="mono">Scene</th>
                <th scope="col" className="mono">You get</th>
                <th scope="col" className="mono">Notes</th>
              </tr>
            </thead>
            <tbody>
              {CALL_SHEET.map((c) => (
                <tr key={c.hour} className={`doc__row ${c.hour === NIGHT_HOUR ? 'is-marked' : ''}`}>
                  <td className="mono doc__time">
                    <span className="doc__mark">
                      H+{pad2(c.hour)}
                      {c.hour === NIGHT_HOUR && (
                        <svg className="doc__ring" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true">
                          <path d="M10,34 C6,12 70,4 120,6 C178,9 196,22 190,36 C182,54 110,58 60,55 C24,52 4,44 14,24" />
                        </svg>
                      )}
                    </span>
                  </td>
                  <td className="doc__scene display">{c.moment}</td>
                  <td className="mono doc__get">{c.outcome}</td>
                  <td className="doc__note">
                    {c.line}
                    {/* Written in the margin: the circled hour as a time of day, 'Sun 03:00'. */}
                    {c.hour === NIGHT_HOUR && <span className="doc__margin serif">{wallTime(NIGHT_HOUR)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="doc__notes">
            <p className="mono doc__notes-head">Department notes</p>
            {SPONSOR_OUTCOMES.map((o) => (
              <div key={o.key} className="doc__dept">
                <h3 className="display">{o.title}</h3>
                <p>{o.line}</p>
              </div>
            ))}
          </div>
          <span className="stamp stamp--doc mono" aria-hidden="true">
            Sponsor copy
          </span>
        </div>
        <div className="callsheet__end">
          <p className="callsheet__sign display" data-fx="lines">
            One partner for hackathons across India. We pick <em className="serif">the ones that fit your audience.</em>
          </p>
          <div className="actions" data-fx="fade">
            <Button to="/partner">Book a {CALL_MINUTES}-minute call</Button>
            <Button href={CONTACT.emailHref} variant="ghost">
              {CONTACT.email}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ----------------------------------------------------------------- 07 the lineup */
/** The room the partners helped fill, printed from their names (see namesScene.ts). */
const ROOM = { photo: 'dsc00002', crop: [0.03, 0.36, 0.97, 1] as [number, number, number, number] }

/**
 * Every partner, printed into a photograph of a Genesis room. From a distance it is the crowd; up
 * close every line of the engraving is a run of partner names. A loupe follows the pointer and
 * lights up every place a name appears. The full index sits underneath as plain text.
 */
export function Lineup() {
  const room = photo(ROOM.photo)
  return (
    <section className="lineup theme-ink" data-theme="ink" data-chapter={CHAPTER.lineup.name} data-hour={CHAPTER.lineup.hour} aria-labelledby="lineup-title">
      <TornEdge seed={33} />
      <div className="lineup__stage">
        <canvas className="lineup__gl" data-photo={room.src} data-crop={ROOM.crop.join(',')} aria-hidden="true" />
        {/* Without WebGL: the same crowd as an engraved plate. */}
        <img className="lineup__still" src="/story/dsc09998.webp" alt="" loading="lazy" />
        <div className="lineup__hud">
          <div className="lineup__mast mono">
            <span>{kicker(CHAPTER.lineup)}</span>
            <span>
              Zoom <b className="lineup__zv">100%</b>
            </span>
          </div>
          <div className="lineup__head">
            <h2 id="lineup-title" className="lineup__title display">
              Look <em className="serif">closer.</em>
            </h2>
            <p className="lineup__sub mono">A Genesis room, printed line by line</p>
          </div>
          <p className="lineup__reveal" aria-hidden="true">
            Every line is a name. <em className="serif">The brands, communities, clubs and campuses in our lineup.</em>
          </p>
          <p className="lineup__hint mono" aria-hidden="true">
            <span className="lineup__hint--fine">Move over the room to find a name</span>
            <span className="lineup__hint--touch">Tap the room to find a name</span>
          </p>
          <div className="lineup__loupe" aria-hidden="true">
            <i />
          </div>
          <p className="lineup__tip mono" aria-hidden="true" />
        </div>
      </div>
      <div className="lineup__after wrap">
        <div className="lineup__sum">
          <p className="lineup__big display">
            {LINEUP_TOTAL} names. <em className="serif">One picture.</em>
          </p>
          <p className="lead">
            Brands, chains, communities, clubs and campuses that have put their name on a Genesis weekend.{' '}
            <span className="lineup__if-live">Every one of them is printed in the picture above.</span>
            <span className="lineup__if-still">Open the index below to read every one.</span>
          </p>
        </div>
        <div className="lineup__side">
          <ul className="lineup__tiers" aria-label="Partners by category">
            {LINEUP.map((t, i) => (
              <li key={t.id} className={`lineup__chip ${i === 0 ? 'lineup__chip--spot' : ''}`}>
                {t.label} <b>{t.names.length}</b>
              </li>
            ))}
          </ul>
          <div className="actions">
            <Button to="/partner" variant="accent">
              Add your name to the lineup
            </Button>
          </div>
        </div>
        <details className="lineup__index">
          <summary className="mono">Index of all {LINEUP_TOTAL} names</summary>
          <div className="lineup__cols">
            {LINEUP.map((t) => (
              <section key={t.id} className="lineup__col">
                <h3 className="mono">
                  {t.label} <span>{t.names.length}</span>
                </h3>
                <ul>
                  {t.names.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </details>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- 08 admit one */
function Guilloche() {
  const paths = useMemo(() => {
    const out: string[] = []
    for (let k = 0; k < 16; k++) {
      let d = ''
      for (let x = 0; x <= 400; x += 2) {
        const y = 60 + Math.sin(x * 0.045 + k * 0.42) * (26 + 10 * Math.sin(x * 0.011 + k)) + Math.sin(x * 0.13 + k * 1.3) * 3
        d += `${x === 0 ? 'M' : 'L'}${x},${y.toFixed(1)} `
      }
      out.push(d)
    }
    return out
  }, [])
  return (
    <svg className="ticket__guilloche" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true">
      {paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  )
}

export function Admit() {
  return (
    <section className="admit theme-spot" data-theme="spot" data-chapter={CHAPTER.builders.name} data-hour={CHAPTER.builders.hour} aria-labelledby="admit-title">
      <TornEdge seed={13} />
      <div className="wrap admit__grid">
        <div className="admit__copy">
          <Masthead c={CHAPTER.builders} />
          <h2 id="admit-title" className="admit__title display" data-fx="lines">
            Your genesis is a <em className="serif">weekend away.</em>
          </h2>
          <p className="lead" data-fx="fade">
            Ship something real with people you met that morning.
          </p>
          <p className="admit__follow mono" data-fx="fade">
            Follow along:{' '}
            {SOCIALS.map((s, i) => (
              <Fragment key={s.href}>
                {i > 0 && ' · '}
                <a href={s.href} target="_blank" rel="noopener noreferrer">
                  {s.label} ↗<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Fragment>
            ))}
          </p>
        </div>
        <div className="ticket-wrap">
          <div className="ticket">
            <div className="ticket__main">
              <Guilloche />
              <div className="ticket__vignette">
                <img src="/story/dsc09267.webp" alt={photo('dsc09267').alt} loading="lazy" width={900} height={600} />
              </div>
              <div className="ticket__body">
                <p className="ticket__series mono">Hackers Occupied · {DELHI.where}</p>
                <p className="ticket__admit display">
                  Admit one <em className="serif">builder</em>
                </p>
                <p className="ticket__when mono">{DELHI.when}</p>
                <ol className="ticket__terms">
                  <li>Mentors who’ve shipped.</li>
                  <li>Judges who hire.</li>
                  <li>A certificate you can share.</li>
                </ol>
                <p className="ticket__fine mono">Not a ticket yet: registration has not opened. Register interest to hear first.</p>
              </div>
            </div>
            <div className="ticket__stub">
              <p className="ticket__no mono">No. HO·{DELHI.edition.slice(-2)}</p>
              <Link to={`${DELHI.path}#register`} className="ticket__cta" data-cursor="Register">
                <span className="display">Register interest</span>
                <span className="mono">Delhi {DELHI.edition} →</span>
              </Link>
              <p className="ticket__keep mono" aria-hidden="true">
                Keep this stub
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- 09 credits */
/** The proof events by the role Genesis played there, in plate order: 'Event Partner at' three of them, 'Organised' one. */
const EVENT_CREDITS = (() => {
  const rows = new Map<string, string[]>()
  PROOF_EVENTS.forEach((p) => {
    const credit = p.own ? p.role : `${p.roleLabel} at`
    rows.set(credit, [...(rows.get(credit) ?? []), p.name])
  })
  return [...rows]
})()

export function Credits() {
  const roll: Array<[string, string[]]> = [
    ['Starring', [`${HEADLINE.participantsLabel} builders`]],
    ['With', ['Mentors who’ve shipped', 'Judges who hire']],
    ['On location in', METROS],
    ...EVENT_CREDITS,
    ['Run by', TEAM.map((m) => m.name)],
  ]
  return (
    <section id="demo" className="credits theme-ink" data-theme="ink" data-chapter={CHAPTER.demo.name} data-hour={CHAPTER.demo.hour} aria-labelledby="credits-title">
      <TornEdge seed={21} />
      <div className="credits__inner wrap">
        <div className="demo__dial" aria-hidden="true">
          <svg viewBox="0 0 200 200">
            {/* One tick for every hour of the event, a longer one every six. */}
            {Array.from({ length: EVENT_HOURS }, (_, i) => (
              <line key={i} className="demo__tick" x1="100" y1="6" x2="100" y2={i % 6 === 0 ? 20 : 13} transform={`rotate(${(i * 360) / EVENT_HOURS} 100 100)`} />
            ))}
            <circle className="demo__track" cx="100" cy="100" r="82" />
            <circle className="demo__arc" cx="100" cy="100" r="82" pathLength={1} />
          </svg>
          <span className="demo__time display">
            <span className="demo__hh">{EVENT_HOURS}</span>:00
          </span>
        </div>
        <p className="credits__kicker mono">{kicker(CHAPTER.demo)}</p>
        <h2 id="credits-title" className="credits__title display" data-fx="lines">
          Time. Hands off <em className="serif">keyboards.</em>
        </h2>
        <div className="endroll">
          <p className="endroll__head mono">The Genesis Experience</p>
          {roll.map(([role, names]) => (
            <div key={role} className="endroll__row">
              <span className="endroll__role mono">{role}</span>
              <ul className={`endroll__names ${names.length > 6 ? 'endroll__names--cols' : ''}`}>
                {names.map((n) => (
                  <li key={n} className="serif">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="endroll__end display">
            See you at hour <em className="serif">zero.</em>
          </p>
          <div className="actions endroll__actions">
            <Button to="/partner" variant="accent">
              Partner with Genesis
            </Button>
            <Button to={DELHI.path} variant="ghost">
              See Delhi
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
