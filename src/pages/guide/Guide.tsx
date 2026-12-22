import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Page } from '../../components/layout/Page'
import { PageHero } from '../../components/layout/PageHero'
import { NextUp } from '../../components/ui/Bits'
import { useFx } from '../../lib/fx'
import { isFinePointer } from '../../lib/motion'
import { track } from '../../lib/analytics'
import guide from '../../data/guide.json'
import { guideHref as hrefOf, type GuideArticleMeta as Article } from '../../data/routes'
import { CONTACT } from '../../data/site'
import { CONTACT_TOKENS, fillTokens } from '../../data/tokens'
import contentJson from './content.json'
import NotFound from '../NotFound'

type Section = { id: string; title: string; text?: string; callout?: { type: string; title: string; text: string }; checklist?: Array<{ id: string; text: string }> }
type Content = { subtitle: string; heroText: string; sections: Section[] }
const CONTENT = fillTokens(contentJson as Record<string, Content>, CONTACT_TOKENS)
const contentOf = (a: Article) => CONTENT[`${a.categoryId}/${a.slug}`]
const navTitle = (a: Article) => ('navTitle' in a && a.navTitle) || a.title
const isDraft = (a: Article) => a.status !== 'published'

const BY_TOPIC: Article[] = guide.categories.flatMap((c) => c.articles.map((s) => guide.articles.find((a) => a.categoryId === c.id && a.slug === s)!))
const FINISHED = BY_TOPIC.filter((a) => !isDraft(a))
const DRAFTS = BY_TOPIC.filter(isDraft)
const DRAFT_TOPICS = guide.categories.map((c) => ({ ...c, drafts: DRAFTS.filter((a) => a.categoryId === c.id) })).filter((c) => c.drafts.length)
/** The order of the menu and of Previous and Next: finished guides first, then the ones being written. */
const ORDERED = [...FINISHED, ...DRAFTS]
const HOME = ORDERED[0]
const checklistSize = (c: Content) => c.sections.reduce((n, s) => n + (s.checklist?.length ?? 0), 0)

/** Read time from the words actually on the page, at roughly 200 words a minute. */
function readTime(c: Content) {
  const text = [c.heroText, ...c.sections.flatMap((s) => [s.title, s.text ?? '', s.callout?.title ?? '', s.callout?.text ?? '', ...(s.checklist ?? []).map((x) => x.text)])].join(' ')
  const words = text.split(/\s+/).filter(Boolean).length
  return `${Math.max(1, Math.round(words / 200))} min read`
}

const isMac = () => /mac|iphone|ipad|ipod/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || navigator.userAgent)

/** One block: a paragraph, a bullet list (lines starting "- ") or a numbered list ("1. "). */
function Block({ text }: { text: string }) {
  const lines = text.split('\n').filter(Boolean)
  if (lines.length === 1) return <p>{text}</p>
  if (lines.every((l) => /^\d+\.\s/.test(l))) return <ol className="garticle__ol">{lines.map((l) => <li key={l}>{l.replace(/^\d+\.\s/, '')}</li>)}</ol>
  return <ul className="garticle__ul">{lines.map((l) => <li key={l}>{l.replace(/^-\s/, '')}</li>)}</ul>
}

/** Blocks are separated by a blank line. */
function Body({ text }: { text: string }) {
  return <>{text.split(/\n{2,}/).map((b, i) => <Block key={i} text={b} />)}</>
}

function Checklist({ scope, items }: { scope: string; items: Array<{ id: string; text: string }> }) {
  const key = `gh-guide:${scope}`
  const [done, setDone] = useState<string[]>([])
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(key) || '[]')) } catch { /* storage blocked */ }
  }, [key])
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((x) => x !== id) : [...done, id]
    setDone(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* storage blocked */ }
  }
  return (
    <fieldset className="checklist">
      <legend className="mono">Checklist · {done.length}/{items.length}</legend>
      {items.map((it) => (
        <label key={it.id} className={done.includes(it.id) ? 'is-done' : ''}>
          <input type="checkbox" checked={done.includes(it.id)} onChange={() => toggle(it.id)} />
          <span className="checklist__box" aria-hidden="true" />
          <span>{it.text}</span>
        </label>
      ))}
    </fieldset>
  )
}

/** The finished guides on the guide's home page, each with what it covers, its length and its checklist. */
function FinishedGuides() {
  return (
    <section id="finished-guides" className="garticle__sec" data-fx="fade">
      <h2 className="display">Finished guides</h2>
      <ul className="guide__done">
        {FINISHED.filter((a) => a !== HOME).map((a) => {
          const c = contentOf(a)
          return (
            <li key={hrefOf(a)}>
              <Link to={hrefOf(a)} className="guide__done-link">
                <span className="guide__done-title">{a.title}</span>
                <span className="muted">{a.desc}.</span>
                <span className="mono faint">{readTime(c)}{checklistSize(c) > 0 && ` · checklist of ${checklistSize(c)}`}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function Guide() {
  const { category, slug } = useParams()
  const { hash } = useLocation()
  const ref = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  // The shortcut depends on the visitor's keyboard, so it is added after mount and only where there is one.
  const [shortcut, setShortcut] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const fold = useRef<HTMLDetailsElement>(null)
  const article = category ? ORDERED.find((a) => a.categoryId === category && a.slug === slug) : HOME
  const path = article && hrefOf(article)
  useFx(ref, undefined, [path])

  useEffect(() => {
    if (isFinePointer()) setShortcut(isMac() ? '⌘K' : 'Ctrl K')
  }, [])
  // The footer's "All guides" link lands on the menu: unfold it on a phone.
  useEffect(() => {
    if (hash === '#all-guides' && fold.current) fold.current.open = true
  }, [hash, path])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search.current?.focus() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const hits = useMemo(() => {
    const n = q.trim().toLowerCase()
    if (!n) return null
    return ORDERED.filter((a) => JSON.stringify([a.title, a.desc, contentOf(a)]).toLowerCase().includes(n))
  }, [q])

  if (!article) return <NotFound />
  const i = ORDERED.indexOf(article)
  const prev = ORDERED[i - 1]
  const next = ORDERED[i + 1]
  const content = contentOf(article)
  const sections = content.sections
  const draft = isDraft(article)
  const toc = article === HOME ? [{ id: 'finished-guides', title: 'Finished guides' }, ...sections] : sections
  const menuLink = (a: Article) => (
    <li key={hrefOf(a)}>
      <Link to={hrefOf(a)} aria-current={a === article ? 'page' : undefined}>{navTitle(a)}{isDraft(a) && <span className="sr-only"> (being written)</span>}</Link>
    </li>
  )

  return (
    // Keyed by article: a new Page tells the curtain the next article is in, so it lifts at once.
    <Page key={path}>
      <div ref={ref}>
        <PageHero size="m" eyebrow={`Organiser guide · ${article.categoryTitle}`} title={article.title} lead={content.subtitle} />
        <section className="section section--tight guide">
          <div className="wrap guide__grid">
            <nav id="all-guides" className="guide__nav" aria-label="Guide contents" data-lenis-prevent>
              <label className="search">
                <span className="sr-only">Search the guide</span>
                <input ref={search} type="search" placeholder={`Search the guide  ${shortcut}`.trim()} value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
              {hits ? (
                <ul className="guide__hits">
                  {hits.map((a) => (
                    <li key={hrefOf(a)}><Link to={hrefOf(a)} onClick={() => { track('Guide search result', { article: a.slug, results: hits.length }); setQ('') }}>{a.title}<span className="mono faint">{isDraft(a) ? 'Being written' : a.categoryTitle}</span></Link></li>
                  ))}
                  {!hits.length && <li className="muted">No articles match.</li>}
                </ul>
              ) : (
                <>
                  {/* On a phone the list stays folded until asked for, with no script (pages.css). The
                      list sits next to the disclosure, so a wide screen can show it whatever its state. */}
                  <details ref={fold} className="guide__fold">
                    <summary className="mono" aria-controls="guide-list">All guides</summary>
                  </details>
                  <div id="guide-list" className="guide__list">
                    <p className="mono guide__label">Finished</p>
                    <ul>{FINISHED.map(menuLink)}</ul>
                    <p className="mono faint guide__label">Being written</p>
                    {DRAFT_TOPICS.map((c) => (
                      <details key={c.id} className="guide__topic" open={draft && c.id === article.categoryId}>
                        <summary className="mono faint">{c.title}</summary>
                        <ul>{c.drafts.map(menuLink)}</ul>
                      </details>
                    ))}
                  </div>
                </>
              )}
            </nav>
            <article className="garticle">
              <p className="mono faint garticle__meta">Updated {article.lastUpdated} · {draft ? 'Being written' : readTime(content)} · Structure adapted from the <a className="ul" href="https://guide.mlh.io" target="_blank" rel="noopener noreferrer">MLH Hackathon Organizer Guide</a></p>
              {draft && (
                <aside className="callout callout--draft">
                  <strong className="mono">Being written</strong>
                  <p>This page is an outline. The points in it stand, but the full article with checklists and templates is still being written. The <Link className="ul" to="/guide#finished-guides">finished guides</Link> are listed on the guide's home page.</p>
                </aside>
              )}
              <p className="garticle__hero" data-fx="lines">{content.heroText}</p>
              {article === HOME && <FinishedGuides />}
              {sections.map((s) => (
                <section key={s.id} id={s.id} className="garticle__sec" data-fx="fade">
                  <h2 className="display">{s.title}</h2>
                  {s.text && <Body text={s.text} />}
                  {s.callout && (
                    <aside className={`callout callout--${s.callout.type}`}>
                      <strong className="mono">{s.callout.title}</strong>
                      <Body text={s.callout.text} />
                    </aside>
                  )}
                  {s.checklist && <Checklist scope={`${article.slug}:${s.id}`} items={s.checklist} />}
                </section>
              ))}
              <p className="muted">Something missing or wrong? <a className="ul" href={CONTACT.emailHref}>Email {CONTACT.email}</a>.</p>
              <div className="garticle__pager">
                {prev ? <Link to={hrefOf(prev)} className="pager"><span className="mono faint">← Previous{isDraft(prev) && ' · being written'}</span><span className="display">{prev.title}</span></Link> : <span />}
                {next ? <Link to={hrefOf(next)} className="pager pager--next"><span className="mono faint">Next{isDraft(next) && ' · being written'} →</span><span className="display">{next.title}</span></Link> : <span />}
              </div>
            </article>
            <aside className="guide__toc">
              <p className="mono faint">On this page</p>
              <ul>
                {toc.map((s) => (
                  <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>
                ))}
              </ul>
            </aside>
          </div>
        </section>
        <NextUp to="/collaborate" kicker="Running a hackathon?" title="Bring Genesis in" meta="We help with sponsors, judges and mentors" />
      </div>
    </Page>
  )
}
