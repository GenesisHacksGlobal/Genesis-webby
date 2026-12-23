import { useMemo, useRef, useState } from 'react'
import { Page } from '../components/layout/Page'
import { PageHero } from '../components/layout/PageHero'
import { Button, Count, Kicker, NextUp, SectionHead, Tag, inWords } from '../components/ui/Bits'
import { useFx } from '../lib/fx'
import { gsap } from '../lib/motion'
import { photoSrcSet } from '../data/images'
import { PUNE, PUNE_CATEGORIES, PUNE_DETAILS, PUNE_EVENT, PUNE_FACTS, PUNE_SCHEDULE, PUNE_STORY, type Activity } from '../data/site'

/** Durations come from the schedule's own timestamps, so the facts and headings cannot drift apart. */
const hoursBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 3_600_000)
const EVENT_HOURS = hoursBetween(PUNE_DETAILS.startDate, PUNE_DETAILS.endDate)
const HACKING_HOURS = hoursBetween(PUNE_DETAILS.hackingStart, PUNE_DETAILS.submissionDeadline)

/** '2026-08-22T11:00:00+05:30' → '11:00', read from the string as written (IST). */
const clock = (iso: string) => iso.slice(11, 16)
/** '2026-08-22T11:00:00+05:30' → '22 August', in IST wherever the page is rendered. */
const dayMonth = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(new Date(iso))
/** '22 Aug 2026' → '22 Aug'. */
const day = (date: string) => date.replace(/ \d{4}$/, '')
const DAYS = [...new Set(PUNE_SCHEDULE.map((a) => day(a.date)))]
const PHOTO_COUNT = PUNE_STORY.length
const two = (n: number) => String(n).padStart(2, '0')

/*
 * The "What happened" cards quote pune.json's schedule, so a card can't disagree with the timetable
 * further down the page. A renamed activity or a reworded note throws here instead of dropping a figure.
 */
const act = (name: string): Activity => {
  const a = PUNE_SCHEDULE.find((x) => x.activity === name)
  if (!a) throw new Error(`Pune.tsx: no activity "${name}" in pune.json`)
  return a
}
/** The part of an activity's note that matches: quote('Mentoring Round 1', /\d+ minutes/) = '5 minutes'. */
const quote = (name: string, re: RegExp) => {
  const m = re.exec(act(name).notes)
  if (!m) throw new Error(`Pune.tsx: the note on "${name}" no longer matches ${re}`)
  return m[0]
}
const and = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const on = (a: Activity) => `${a.startTime} on ${day(a.date)}`
const MENTORING = PUNE_SCHEDULE.filter((a) => a.type === 'Mentoring')
const LOGITECH = PUNE_SCHEDULE.filter((a) => a.type === 'Sponsor Activity')
const SALESFORCE = act('Salesforce Speaker Session')

const HAPPENED = [
  [`${inWords(PUNE_DETAILS.tracks.length, true)} tracks`, `${and(PUNE_DETAILS.tracks)}. Problem statements went out at ${on(act('Problem Statement Release'))}.`],
  [`${PUNE_FACTS.mentoringRounds} mentoring rounds`, `At ${and(MENTORING.map((a) => `${a.startTime} (${day(a.date)})`))}. Two mentors visited every team, about ${quote('Mentoring Round 1', /\d+ minutes/)} each.`],
  [`${PUNE_FACTS.logitechActivities} Logitech activities`, `Overnight at ${and(LOGITECH.map((a) => a.startTime))}. One person per team took part while the rest kept building.`],
  ['Creator challenges', `${quote('Creator Challenge Release', /^\d+ to \d+/)} challenges released at ${on(act('Creator Challenge Release'))}. Submissions closed at ${on(act('Creator Track Submission Deadline'))}.`],
  ['Salesforce session', `Optional session with Salesforce engineers on ${day(SALESFORCE.date)}, ${SALESFORCE.startTime} to ${SALESFORCE.endTime}. E-certificates for those who attended.`],
  ['Food at the desks', `Cornitos snacks and Red Bull at ${act('Cornitos Snacks + Red Bull').startTime}, dinner at ${act('Dinner').startTime}, midnight snacks, then tea and breakfast at ${act('Morning Tea + Breakfast').startTime}, all served at team tables.`],
]
const TYPES = Object.keys(PUNE_CATEGORIES)

/**
 * How wide each strip photo is drawn, by layout slot (.strip__fig--0/1/2 in pages.css): on desktop a
 * 3:2 photo covers a frame of fixed height, so its width follows the screen's width or its height.
 */
const STRIP_SIZES = ['(min-width: 768px) max(55vw, 93vh), 100vw', '(min-width: 768px) max(36vw, 66vh), 100vw', '(min-width: 768px) max(45vw, 78vh), 100vw']

export default function Pune() {
  const ref = useRef<HTMLDivElement>(null)
  const [onDay, setOnDay] = useState(0)
  const [type, setType] = useState('')
  const [q, setQ] = useState('')

  useFx(ref, (root, reduced) => {
    if (reduced) return
    // Photo strip: the frames travel sideways while the page is pinned; a counter keeps score.
    const sec = root.querySelector<HTMLElement>('.strip')!
    const track = sec.querySelector<HTMLElement>('.strip__track')!
    const num = sec.querySelector<HTMLElement>('.strip__num')!
    const mm = gsap.matchMedia()
    mm.add('(min-width: 768px)', () => {
      sec.classList.add('strip--live')
      const dist = () => track.scrollWidth - window.innerWidth
      const tween = gsap.to(track, {
        x: () => -dist(),
        ease: 'none',
        scrollTrigger: {
          trigger: sec, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 0.7, invalidateOnRefresh: true,
          onUpdate: (s) => (num.textContent = two(Math.min(PHOTO_COUNT, 1 + Math.floor(s.progress * PHOTO_COUNT)))),
        },
      })
      sec.querySelectorAll<HTMLElement>('.strip__fig img').forEach((img) =>
        gsap.fromTo(img, { xPercent: -9 }, { xPercent: 9, ease: 'none', scrollTrigger: { trigger: img.parentElement, containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } }),
      )
      return () => {
        sec.classList.remove('strip--live')
        gsap.set(track, { clearProps: 'transform' })
      }
    })
    // Schedule spine fills as you read down it.
    gsap.fromTo(root.querySelector('.sched__spine i'), { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: root.querySelector('.sched__list'), start: 'top 60%', end: 'bottom 60%', scrub: true } })
    return () => mm.revert()
  })

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase()
    return PUNE_SCHEDULE.filter((a) => (!onDay || a.dayNum === onDay) && (!type || a.type === type) && (!n || `${a.activity} ${a.notes} ${a.type}`.toLowerCase().includes(n)))
  }, [onDay, type, q])

  return (
    <Page theme="ink">
      <div ref={ref}>
        <PageHero
          theme="ink"
          eyebrow={`Concluded · ${PUNE.when}`}
          title={'Hackers Occupied\n*Pune*'}
          size="l"
          lead={`${PUNE.name} took place on ${PUNE.when} at ${PUNE.where}. The next Hackers Occupied is in Delhi.`}
          actions={
            <>
              <Button to={PUNE.certificatePath} variant="accent">Download your certificate</Button>
              <Button to="/gallery" variant="ghost">See all photos</Button>
              <Button href="#schedule" variant="line" arrow="down">Jump to the schedule</Button>
            </>
          }
          aside={
            <>
              <div className="stat"><span className="stat__label mono">When</span><span className="stat__txt">{PUNE.when}</span></div>
              <div className="stat"><span className="stat__label mono">Where</span><span className="stat__txt">{PUNE.shortWhere}</span></div>
              <div className="stat"><span className="stat__label mono">Format</span><span className="stat__txt">{PUNE_DETAILS.format}, {EVENT_HOURS} hours on site, {HACKING_HOURS} of them hacking</span></div>
              <div className="stat"><span className="stat__label mono">Headcount</span><span className="stat__txt">{PUNE_EVENT.participants}</span></div>
              <div className="stat"><span className="stat__label mono">Prize pool</span><span className="stat__txt">{PUNE_DETAILS.prizePool}</span></div>
            </>
          }
        />
        <section className="strip theme-ink" data-theme="ink" aria-label="Photos from the event">
          <div className="strip__hud mono wrap" aria-hidden="true">
            <span><b className="strip__num">{two(1)}</b> / {two(PHOTO_COUNT)}</span>
            <span>Photos · {DAYS[0]} → {DAYS[DAYS.length - 1]}</span>
          </div>
          <div className="strip__track">
            {PUNE_STORY.map((p, i) => (
              <figure key={p.file} className={`strip__fig strip__fig--${i % 3}`}>
                <div className="frame">
                  <img src={p.src} srcSet={photoSrcSet(p.src)} sizes={STRIP_SIZES[i % 3]} alt={p.alt} width={p.width} height={p.height} loading={i < 2 ? 'eager' : 'lazy'} decoding="async" />
                </div>
                <figcaption className="frame__cap mono">
                  <span>{two(i + 1)} · {p.caption}</span>
                  <span className="faint">{p.meta}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
        <section className="section theme-paper" data-theme="paper">
          <div className="wrap">
            <SectionHead n="01" kicker="What happened" title={`${inWords(PUNE_FACTS.days, true)} days at *${PUNE.shortWhere}*`} />
            <div className="happened" data-fx="stagger">
              {HAPPENED.map(([t, line], i) => (
                <article key={t} className="happened__card">
                  <span className="mono faint">{two(i + 1)}</span>
                  <h3 className="display">{t}</h3>
                  <p className="muted">{line}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="schedule" className="section theme-ink" data-theme="ink">
          <div className="wrap">
            <SectionHead n="02" kicker="Schedule" title={`How the ${EVENT_HOURS} hours *ran*`} intro={`From arrivals at ${clock(PUNE_DETAILS.startDate)} on ${dayMonth(PUNE_DETAILS.startDate)} to the close at ${clock(PUNE_DETAILS.endDate)} on ${dayMonth(PUNE_DETAILS.endDate)}: ${HACKING_HOURS} hours of hacking from ${clock(PUNE_DETAILS.hackingStart)} to the ${clock(PUNE_DETAILS.submissionDeadline)} submission deadline. All ${PUNE_SCHEDULE.length} activities, as scheduled.`} />
            <div className="facts facts--4" data-fx="stagger">
              <div className="fact"><Count n={PUNE_FACTS.activityCount} /><span className="mono faint">Scheduled activities</span></div>
              <div className="fact"><Count n={HACKING_HOURS} /><span className="mono faint">Hours of hacking</span></div>
              <div className="fact"><Count n={PUNE_FACTS.mentoringRounds} /><span className="mono faint">Mentoring rounds</span></div>
              <div className="fact"><Count n={PUNE_FACTS.logitechActivities} /><span className="mono faint">Logitech activities</span></div>
            </div>
            <div className="sched__tools">
              <div className="filters__chips" role="group" aria-label="Day">
                {['Both days', ...DAYS.map((d, i) => `Day ${i + 1} · ${d}`)].map((l, i) => (
                  <button key={l} type="button" className={`fchip ${onDay === i ? 'is-on' : ''}`} aria-pressed={onDay === i} onClick={() => setOnDay(i)}>{l}</button>
                ))}
              </div>
              <label className="search">
                <span className="sr-only">Search the schedule</span>
                <input type="search" placeholder="Search: mentoring, dinner, Logitech" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
            </div>
            <div className="filters__chips sched__types" role="group" aria-label="Activity type">
              <button type="button" className={`fchip ${!type ? 'is-on' : ''}`} aria-pressed={!type} onClick={() => setType('')}>All</button>
              {TYPES.map((t) => (
                <button key={t} type="button" className={`fchip ${type === t ? 'is-on' : ''}`} aria-pressed={type === t} onClick={() => setType(type === t ? '' : t)}>
                  <i className="swatch" style={{ background: PUNE_CATEGORIES[t].color }} />
                  {t}
                </button>
              ))}
            </div>
            <p className="mono faint" aria-live="polite" style={{ margin: '1.5rem 0' }}>Showing {rows.length} of {PUNE_SCHEDULE.length} activities</p>
            <div className="sched__list">
              <span className="sched__spine" aria-hidden="true"><i /></span>
              <ol>
                {rows.map((a) => (
                  <li key={a.id} className={`act ${a.milestone ? 'is-milestone' : ''}`} style={{ '--c': PUNE_CATEGORIES[a.type]?.color } as React.CSSProperties}>
                    <span className="act__time mono">
                      {a.startTime}
                      {a.endTime !== a.startTime && <span className="faint"> → {a.endTime}</span>}
                    </span>
                    <span className="act__dot" aria-hidden="true" />
                    <div className="act__body">
                      <p className="act__meta mono">
                        <span style={{ color: 'var(--c)' }}>{a.type}</span>
                        {a.milestone && <Tag tone="solid">Milestone</Tag>}
                        <span className="faint">{a.date}</span>
                      </p>
                      <h3 className="act__title">{a.activity}</h3>
                      <p className="muted">{a.notes}</p>
                      <p className="mono faint">{a.participantImpact} · {a.duration}</p>
                    </div>
                  </li>
                ))}
              </ol>
              {!rows.length && <p className="lead">Nothing matches. Try another word or clear the filters.</p>}
            </div>
          </div>
        </section>
        <section className="section section--tight theme-amber" data-theme="amber">
          <div className="wrap endcta">
            <Kicker>Certificates</Kicker>
            <h2 className="display" data-fx="lines">Took part? Get your <em className="serif">certificate.</em></h2>
            <p className="lead" data-fx="fade">Use the email and phone number you registered with.</p>
            <div data-fx="fade"><Button to={PUNE.certificatePath}>Download certificate</Button></div>
          </div>
        </section>
        <NextUp />
      </div>
    </Page>
  )
}
