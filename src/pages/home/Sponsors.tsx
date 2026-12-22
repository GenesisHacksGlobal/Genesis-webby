import { EVENT_YEARS, LINEUP, LINEUP_TOTAL } from '../../data/site'

/**
 * The strip under the hero: the headline tier of the lineup (LINEUP 'headliners' in
 * src/data/site.ts) as one quiet line of names on ink, moving in a loop. Names only: logos stay off
 * the site until each brand approves its mark in writing. The unapproved logo files are kept in
 * design/logos-pending-approval/, outside public/, so they are not deployed.
 */
const HEADLINERS = LINEUP.find((t) => t.id === 'headliners') ?? noHeadliners()
const NAMES = HEADLINERS.names
/** Throws at module load, so a renamed tier fails the build instead of shipping an empty strip. */
function noHeadliners(): never {
  throw new Error("src/pages/home/Sponsors.tsx: LINEUP has no 'headliners' tier")
}

/** The years the events archive covers, e.g. '2024–2026'. */
const YEARS = EVENT_YEARS.map(Number).filter((y) => y > 0)
const SPAN = `${Math.min(...YEARS)}–${Math.max(...YEARS)}`

function NameRow({ copy }: { copy?: boolean }) {
  return (
    <ul className="spons__set" aria-hidden={copy || undefined}>
      {NAMES.map((n) => (
        <li key={n} className="spons__item display">
          {n}
        </li>
      ))}
    </ul>
  )
}

export function Sponsors() {
  return (
    <section className="spons theme-ink" data-theme="ink" aria-labelledby="spons-title">
      <div className="spons__head wrap">
        <h2 id="spons-title" className="spons__title mono">
          In the room with
        </h2>
        <p className="spons__note mono">
          {HEADLINERS.label} names from our lineup of {LINEUP_TOTAL} · events {SPAN}
        </p>
      </div>
      <div className="spons__window">
        <div className="spons__track">
          <NameRow />
          {/* The same names again, so the loop is seamless; screen readers get the list once. */}
          <NameRow copy />
        </div>
      </div>
    </section>
  )
}
