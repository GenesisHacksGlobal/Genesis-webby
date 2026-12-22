import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './Button'
import { CONTACT, DELHI, daysToDelhi } from '../../data/site'

/** Mono eyebrow with an index, the way every section introduces itself. */
export function Kicker({ n, children, className = '' }: { n?: string; children: ReactNode; className?: string }) {
  return (
    <p className={`kicker mono ${className}`} data-fx="fade">
      {n && <span className="kicker__n">({n})</span>}
      <span>{children}</span>
    </p>
  )
}

/** Parses *italic serif* segments inside display headings: "hour *zero*." */
export function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('*') ? (
          <em key={i} className="serif">
            {p.slice(1, -1)}
          </em>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  )
}

export function SectionHead({ n, kicker, title, intro, as = 'h2', className = '' }: { n?: string; kicker?: string; title: string; intro?: ReactNode; as?: 'h2' | 'h3'; className?: string }) {
  const H = as
  return (
    <header className={`shead ${className}`}>
      {kicker && <Kicker n={n}>{kicker}</Kicker>}
      <H className="shead__title display" data-fx="lines">
        <Rich text={title} />
      </H>
      {intro && (
        <div className="shead__intro lead" data-fx="fade" data-delay="0.15">
          {intro}
        </div>
      )}
    </header>
  )
}

export function Tag({ children, tone = 'line' }: { children: ReactNode; tone?: 'line' | 'solid' | 'accent' | 'warn' }) {
  return <span className={`tag tag--${tone} mono`}>{children}</span>
}

/**
 * Days to the Delhi start, or null: null while the dates are unconfirmed, and null until the page
 * has mounted, because the count reads the clock (prerendered HTML must not depend on the time).
 */
export function useDaysToDelhi() {
  const [days, setDays] = useState<number | null>(null)
  useEffect(() => {
    if (DELHI.datesConfirmed) setDays(daysToDelhi())
  }, [])
  return days
}

/**
 * "Next up" band that closes most pages and points at the next action. Only a card that points
 * at the Delhi page (the default) carries the Delhi date line; any other card shows its own
 * kicker and meta and nothing else.
 */
export function NextUp({ to = DELHI.path, kicker = 'Next up', title = `${DELHI.name} '${DELHI.edition.slice(-2)}`, meta }: { to?: string; kicker?: string; title?: string; meta?: string }) {
  const delhi = to === DELHI.path
  const days = useDaysToDelhi()
  // The date sits in the kicker, so the default meta gives where, how long and how big.
  const line = days === null ? DELHI.when : `${DELHI.whenShort} · ${days} days to go`
  const note = meta ?? (delhi ? `${DELHI.where} · ${DELHI.format} · ${DELHI.teams} teams` : null)
  return (
    <section className="nextup theme-violet" data-theme="violet">
      <Link to={to} className="nextup__link wrap" data-cursor="Go">
        <span className="mono nextup__kicker">{delhi ? `${kicker} · ${line}` : kicker}</span>
        <span className="nextup__title display">{title}</span>
        {note && <span className="nextup__meta mono">{note}</span>}
        <span className="nextup__arrow" aria-hidden="true">→</span>
      </Link>
    </section>
  )
}

/** The partner inbox and phone, from CONTACT, so a change of number or address is one edit. */
export function ContactLines({ className = '' }: { className?: string }) {
  return (
    <div className={`contact-lines ${className}`}>
      <a href={CONTACT.emailHref} className="contact-lines__big" data-cursor="Write">
        {CONTACT.email}
      </a>
      <a href={CONTACT.phoneHref} className="contact-lines__big" data-cursor="Call">
        {CONTACT.phone}
      </a>
      <p className="mono faint">We reply {CONTACT.replyTime}.</p>
    </div>
  )
}

export function Actions({ children }: { children: ReactNode }) {
  return <div className="actions">{children}</div>
}

export { Button }
