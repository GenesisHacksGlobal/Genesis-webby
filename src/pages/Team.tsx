import { useRef } from 'react'
import { Page } from '../components/layout/Page'
import { PageHero } from '../components/layout/PageHero'
import { Button, Kicker, NextUp } from '../components/ui/Bits'
import { useFx } from '../lib/fx'
import { CONTACT, TEAM } from '../data/site'
import { two } from '../data/words'
import './Team.css'

/**
 * A row of team.json. Role and photo are null until each person confirms them; fill them in there
 * and the card shows them. bio and linkedin are optional and work the same way.
 */
type Member = {
  id: string
  name: string
  /** What they do at Genesis, for example "Partnerships". */
  role: string | null
  /** Path under public/, for example "/team/name.webp". A square crop fits the card. */
  photo: string | null
  /** One line on what they run. */
  bio?: string | null
  /** Full profile URL. */
  linkedin?: string | null
}
const MEMBERS: Member[] = TEAM

const CARDS = [
  { bg: 'var(--ink)', fg: 'var(--paper)' },
  { bg: 'var(--vermilion-deep)', fg: 'var(--paper)' },
  { bg: 'var(--paper-3)', fg: 'var(--ink)' },
  { bg: 'var(--ink-3)', fg: 'var(--paper)' },
]

export default function Team() {
  const ref = useRef<HTMLDivElement>(null)
  useFx(ref)
  return (
    <Page>
      <div ref={ref}>
        <PageHero size="l" title={'The people who\nrun *Genesis.*'} lead="Genesis is run by a small core team. These are the people you will talk to about sponsorships, events and partnerships." />
        <section className="section section--tight">
          <div className="wrap">
            <Kicker n={`${two(MEMBERS.length)} people`}>Core team · Who you will work with</Kicker>
            <ul className="people">
              {MEMBERS.map((m, i) => (
                <li key={m.id} id={`member-${m.id}`} className="person" style={{ '--card-bg': CARDS[i % CARDS.length].bg, '--card-fg': CARDS[i % CARDS.length].fg } as React.CSSProperties}>
                  <span className="mono person__n">{m.id}</span>
                  {m.photo && <img className="person__photo" src={m.photo} alt={`Portrait of ${m.name}`} width={640} height={640} loading="lazy" />}
                  <div className="person__body">
                    <h2 className="person__name display" data-fx="chars">{m.name}</h2>
                    {m.role && <p className="mono">{m.role}</p>}
                    {m.bio && <p>{m.bio}</p>}
                    {m.linkedin && (
                      <p>
                        <a className="ul mono" href={m.linkedin} target="_blank" rel="noopener noreferrer">
                          LinkedIn<span className="sr-only"> profile of {m.name} (opens in a new tab)</span> ↗
                        </a>
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="section theme-ink" data-theme="ink">
          <div className="wrap endcta">
            <Kicker>Join the crew</Kicker>
            <h2 className="display" data-fx="lines">
              Want to help <em className="serif">run events?</em>
            </h2>
            <p className="lead" data-fx="fade">We need people for event operations, partnerships, design, engineering and campus work. Read what each area involves and tell us what you want to do.</p>
            <div className="actions" data-fx="fade">
              <Button to="/careers" variant="accent">Ways to join</Button>
              <Button href={CONTACT.emailHref} variant="ghost">Email the team</Button>
            </div>
          </div>
        </section>
        <NextUp />
      </div>
    </Page>
  )
}
