import { useRef } from 'react'
import { Page } from '../components/layout/Page'
import { PageHero } from '../components/layout/PageHero'
import { Button, NextUp, Rich, SectionHead } from '../components/ui/Bits'
import { useFx } from '../lib/fx'
import { gsap } from '../lib/motion'
import { CONTACT, DELHI } from '../data/site'
import { CODE_OF_CONDUCT, RULES } from '../data/values'
import { delhiRich, numberWord, two } from '../data/words'

const CARDS = [
  { bg: 'var(--paper-2)', fg: 'var(--ink)' },
  { bg: 'var(--ink)', fg: 'var(--paper)' },
  { bg: 'var(--vermilion-deep)', fg: 'var(--paper)' },
  { bg: 'var(--paper-3)', fg: 'var(--ink)' },
  { bg: 'var(--vermilion)', fg: 'var(--ink)' },
  { bg: 'var(--ink-3)', fg: 'var(--paper)' },
]

export default function Values() {
  const ref = useRef<HTMLDivElement>(null)
  // The cards pile up only on wide screens. On a phone a card is most of the screen, so a pile
  // would cover the rule being read; there they are a plain list (.rule-card in pages.css).
  // A card shrinks as the next one covers it and keeps its full colour, so its text always passes
  // contrast. That is why this page does not use stackFx, which also dims the covered card.
  useFx(ref, (root, reduced) => {
    if (reduced) return
    const mm = gsap.matchMedia()
    mm.add('(min-width: 801px)', () => {
      const cards = gsap.utils.toArray<HTMLElement>('.rule-card', root)
      cards.slice(0, -1).forEach((card, i) => {
        gsap.to(card, { scale: 0.9, ease: 'none', scrollTrigger: { trigger: cards[i + 1], start: 'top bottom', end: 'top 15%', scrub: true } })
      })
    })
    return () => mm.revert()
  })
  return (
    <Page>
      <div ref={ref}>
        <PageHero title={'How we\nrun *events.*'} lead="The rules we hold ourselves to when we run a hackathon or partner on one. Hold us to them." />
        <section className="section">
          <div className="wrap">
            <SectionHead n="01" kicker="Read aloud at every kickoff" title={`Our ${numberWord(RULES.length)} *rules*`} />
            <div className="stack">
              {RULES.map((r, i) => (
                <article key={r.title} className="stack__card rule-card" style={{ '--i': i, '--card-bg': CARDS[i % CARDS.length].bg, '--card-fg': CARDS[i % CARDS.length].fg } as React.CSSProperties}>
                  <span className="stack__n mono">Rule {two(i + 1)} / {two(RULES.length)}</span>
                  <h3 className="rule-card__title display">{r.title}</h3>
                  <p className="rule-card__line">{r.line}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section id="code-of-conduct" className="section theme-ink" data-theme="ink">
          <div className="wrap">
            <SectionHead n="02" kicker="At every event" title="Code of *conduct*" />
            <div className="rows" data-fx="stagger">
              {CODE_OF_CONDUCT.map((c, i) => (
                <div key={c.title} className="row row--3">
                  <span className="row__n mono">{two(i + 1)}</span>
                  <h3 className="row__title">{c.title}</h3>
                  <p className="row__meta">{c.line}</p>
                </div>
              ))}
              <div className="row row--3">
                <span className="row__n mono">{two(CODE_OF_CONDUCT.length + 1)}</span>
                <h3 className="row__title">Report a problem</h3>
                <p className="row__meta">
                  At an event, tell any organiser straight away. Afterwards, email <a className="ul" href={`mailto:${CONTACT.conduct}`}>{CONTACT.conduct}</a> or call <a className="ul" style={{ whiteSpace: 'nowrap' }} href={CONTACT.phoneHref}>{CONTACT.phone}</a>.
                </p>
              </div>
            </div>
            <div className="endcta">
              <h2 className="display" data-fx="lines">
                See it in practice at <Rich text={delhiRich('.')} />
              </h2>
              <div className="actions" data-fx="fade">
                <Button to={DELHI.path} variant="accent">About Delhi {DELHI.edition}</Button>
                <Button to="/about" variant="ghost">About Genesis</Button>
              </div>
            </div>
          </div>
        </section>
        <NextUp />
      </div>
    </Page>
  )
}
