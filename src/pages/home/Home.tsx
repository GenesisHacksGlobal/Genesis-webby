// Home-only styles: first, so the co-located files imported below load after them.
import '../../styles/home.css'
import '../../styles/print.css'
import { useRef, type CSSProperties } from 'react'
import { Page } from '../../components/layout/Page'
import { Button } from '../../components/ui/Button'
import { Chars } from '../../components/ui/Chars'
import { useFx } from '../../lib/fx'
import { DELHI, EVENT_HOURS, HEADLINE, wallTime } from '../../data/site'
import { CHAPTER, namedStamp } from './chapters'
import { setupHome } from './homeFx'
import { setupBack } from './backFx'
import { Admit, CallSheetDoc, Credits, Edition, Lineup, Plates, Tally } from './Back'
import { ScrollClock } from './ScrollClock'
import { Novel } from './Novel'
import { Sponsors } from './Sponsors'
import { MAP_R, VIEWS } from './angleViews'

/**
 * The manifesto is hidden in a WebGL sculpture of loose engraving strokes (angleScene.ts): each of
 * the three words reads from one camera angle only, and scrolling flies the camera to each angle.
 * Each word lands on a caption that shows it rather than repeats it (the audit's copy table).
 */
const WORDS = [
  { word: 'Unorthodox.', cap: 'A Google office. An IIT lab. A lecture hall at 3 a.m.' },
  { word: 'Daring.', cap: 'We publish the target before every event and the headcount after it.' },
  { word: 'Fast.', cap: 'One weekend from problem statement to working demo.' },
]

/** The hero's hour ruler: a mark every three hours from hour zero to the end of the event. */
const RULER_STEP = 3
const RULER = Array.from({ length: Math.floor(EVENT_HOURS / RULER_STEP) + 1 }, (_, i) => i * RULER_STEP)
/** Plan view: world position on the floor → SVG units (sculpture centre at 0,0, front at the bottom). */
const plan = (az: number, r: number) => {
  const a = (az * Math.PI) / 180
  const k = 80 / MAP_R
  return [Math.sin(a) * r * k, Math.cos(a) * r * k]
}

function Hero() {
  return (
    <section className="hero theme-paper" data-theme="paper" data-chapter={CHAPTER.hero.name} data-hour={CHAPTER.hero.hour} aria-labelledby="hero-title">
      {/* The last mark sits on the right edge; --cols is the number of gaps (every other mark on phones). */}
      <div className="hero__hours" aria-hidden="true" style={{ '--cols': RULER.length - 1, '--cols-sm': Math.ceil((RULER.length - 1) / 2) } as CSSProperties}>
        {RULER.map((h) => (
          <span key={h} className="hero__hour">
            <i className="mono">{String(h).padStart(2, '0')}</i>
          </span>
        ))}
      </div>
      <canvas className="hero__field" aria-hidden="true" />
      <div className="hero__inner wrap">
        <div className="hero__meta mono hero__fade">
          <span>Genesis Hacks · India</span>
          <span>Hackathons, speaker sessions, builder events</span>
          <span>{wallTime(CHAPTER.hero.hour)} IST</span>
        </div>
        <h1 id="hero-title" className="hero__title display">
          <span className="hero__line">
            <Chars text="Everything" />
          </span>
          <span className="hero__line hero__line--2">
            <Chars text="starts at" />
          </span>
          <span className="hero__line hero__line--3">
            <Chars text="hour" />
            <span className="hero__zero">
              <em className="serif">zero</em>
              <svg className="hero__ring" viewBox="0 0 200 120" preserveAspectRatio="none" aria-hidden="true">
                <ellipse cx="100" cy="62" rx="96" ry="54" />
              </svg>
            </span>
            <Chars text="." />
          </span>
        </h1>
        <div className="hero__foot">
          <p className="hero__lead lead hero__fade">We put companies in front of India’s student builders at {HEADLINE.eventsLabel} events and counting.</p>
          <div className="hero__actions hero__fade">
            <Button to="/partner">Partner with Genesis</Button>
            <Button to={DELHI.path} variant="ghost">
              <span className="hero__series">Hackers Occupied </span>
              {`${DELHI.name.replace('Hackers Occupied ', '')} · ${DELHI.whenShort}`}
            </Button>
          </div>
          <a href="#three-words" className="hero__hint mono hero__fade">
            <span className="hero__hint-line" aria-hidden="true" />
            Scroll to start the clock
          </a>
        </div>
      </div>
      <div className="hero__disc" aria-hidden="true" />
      <p className="hero__cut mono" aria-hidden="true">
        Next · Three words, hidden in one sculpture
      </p>
    </section>
  )
}

function Manifesto() {
  return (
    <section id="three-words" className="mani theme-ink" data-theme="ink" data-chapter={CHAPTER.words.name} data-hour={CHAPTER.words.hour} aria-labelledby="mani-title">
      <canvas className="mani__gl" aria-hidden="true" />
      <div className="mani__hud" aria-hidden="true">
        <div className="mani__top mono">
          <span>{namedStamp(CHAPTER.words)}</span>
          <span>
            Viewpoint <b className="mani__vp">—</b> / 0{WORDS.length}
          </span>
        </div>
        <p className="mani__intro">
          Three words are hidden in here. <em className="serif">Each one reads from a single angle.</em>
        </p>
        <p className="mani__outro display">
          Same parts. <em className="serif">Different angle.</em>
        </p>
        <div className="mani__gauge">
          <div className="mani__meter mono">
            <span>Alignment</span>
            <b className="mani__pct">0%</b>
            <i className="mani__bar">
              <i />
            </i>
          </div>
          <svg className="mani__map" viewBox="-100 -100 200 200">
            <circle className="mani__map-orbit" r={(9 * 80) / MAP_R} />
            <circle className="mani__map-cloud" r="24" />
            {VIEWS.map((v, i) => {
              const [x, y] = plan(v.az, v.r)
              return (
                <g key={i} className="mani__map-vp" transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
                  <circle r="5" />
                  <text y="-11">0{i + 1}</text>
                </g>
              )
            })}
            <line className="mani__map-ray" />
            <circle className="mani__map-cam" r="6" />
          </svg>
        </div>
      </div>
      <h2 id="mani-title" className="sr-only">
        How a Genesis weekend works, from three angles
      </h2>
      <ol className="mani__list">
        {WORDS.map((w, i) => (
          <li key={w.word} className="mani__item">
            <span className="mani__word display" aria-hidden="true">
              {w.word}
            </span>
            <span className="mani__cap">
              <span className="mono">0{i + 1} — </span>
              {/* The word is drawn in WebGL (or shown as aria-hidden type), so screen readers get it here. */}
              <span className="sr-only">{w.word} </span>
              {w.cap}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function Home() {
  const ref = useRef<HTMLDivElement>(null)
  useFx(ref, (root, reduced) => {
    const front = setupHome(root, reduced)
    const back = setupBack(root, reduced)
    return () => {
      front()
      back()
    }
  })
  return (
    <Page theme="ink" className="home">
      <div ref={ref}>
        <Hero />
        <Sponsors />
        <Manifesto />
        <Novel />
        <Tally />
        <Plates />
        <Edition />
        <CallSheetDoc />
        <Lineup />
        <Admit />
        <Credits />
      </div>
      <ScrollClock />
    </Page>
  )
}
