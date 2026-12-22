import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { gsap, ScrollTrigger, isReduced, setMotionPreference, subscribeMotion } from '../../lib/motion'
import { useFx } from '../../lib/fx'
import { scrollToY } from '../../lib/scroll'
import { metaFor } from '../../data/routes'
import { COPYRIGHT_YEAR, FOOTERS } from '../../data/footer'
import { CONTACT, DELHI, SOCIALS } from '../../data/site'
import { delhiYY } from '../../data/words'
import { Rich } from '../ui/Bits'
import { Button } from '../ui/Button'

const COLS = [
  {
    title: 'Events',
    links: [
      { to: '/events', label: 'Events archive' },
      { to: DELHI.path, label: `${DELHI.name} '${delhiYY}` },
      { to: '/gallery', label: 'Gallery' },
    ],
  },
  {
    title: 'Partner',
    links: [
      { to: '/partner', label: 'Sponsor an event' },
      { to: '/collaborate', label: 'Co-host, judge or mentor' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'About',
    links: [
      { to: '/about', label: 'About Genesis' },
      { to: '/values', label: 'How we run events' },
      { to: '/team', label: 'Team' },
      { to: '/careers', label: 'Join the crew' },
      { to: '/guide', label: 'Organiser guide' },
    ],
  },
]

/**
 * The footer is the last beat of every page: a heading and a way to reach us that fit the page
 * (FOOTERS in data/footer.ts, picked by each route in data/routes.ts), and a wordmark that rises
 * letter by letter as the page runs out.
 */
export function Footer() {
  const ref = useRef<HTMLElement>(null)
  // Fixed at mount. App mounts a new footer with each page, once the curtain has covered; reading
  // the live path would swap the heading on the page the visitor is still leaving.
  const { pathname } = useLocation()
  const [copy] = useState(() => FOOTERS[metaFor(pathname).footer ?? 'sponsor'])
  const address = CONTACT[copy.mail]
  // Off until mounted: the pre-rendered page cannot know the visitor's setting.
  const [reduced, setReduced] = useState(false)

  useFx(ref, (root, red) => {
    if (red) return
    const letters = root.querySelectorAll('.ftr__letter')
    gsap.fromTo(
      letters,
      { yPercent: 100 },
      { yPercent: 0, ease: 'none', stagger: 0.06, scrollTrigger: { trigger: root.querySelector('.ftr__mark'), start: 'top bottom', end: 'bottom bottom', scrub: 0.6 } },
    )
    // Slides out from behind the page by no more than its own top padding, so the heading is never cut.
    const inner = root.querySelector<HTMLElement>('.ftr__inner')!
    gsap.fromTo(inner, { y: () => -parseFloat(getComputedStyle(inner).paddingTop) }, { y: 0, ease: 'none', scrollTrigger: { trigger: root, start: 'top bottom', end: 'top 30%', scrub: true, invalidateOnRefresh: true } })
  })

  // Reflects the OS setting too, live.
  useEffect(() => {
    setReduced(isReduced())
    return subscribeMotion(setReduced)
  }, [])

  /*
   * The preference applies at once (CSS transitions, smooth scroll, the cursor, every page
   * opened afterwards). Scroll scenes and WebGL already running on this page were built for
   * the old setting, so the page reloads once to rebuild them.
   */
  const toggleMotion = () => {
    setMotionPreference(reduced ? 'full' : 'reduced')
    setReduced(isReduced())
    window.setTimeout(() => window.location.reload(), 150)
  }

  return (
    <footer ref={ref} className="ftr theme-ink" data-theme="ink">
      <div className="ftr__inner wrap">
        <div className="ftr__top">
          <p className="mono faint" data-fx="fade">
            {copy.kicker}
          </p>
          <h2 className="ftr__title display" data-fx="lines">
            <Rich text={copy.title} />
          </h2>
          <div className="ftr__contact" data-fx="stagger">
            <ul className="ftr__lines">
              <li>
                <a href={`mailto:${address}`} className="ftr__big" data-cursor="Write">
                  {address}
                </a>
              </li>
              {copy.phone && (
                <li>
                  <a href={CONTACT.phoneHref} className="ftr__big" data-cursor="Call">
                    {CONTACT.phone}
                  </a>
                </li>
              )}
            </ul>
            <p className="mono faint">{copy.note}</p>
          </div>
          <ul className="ftr__actions" data-fx="fade">
            {copy.actions.map((a, i) => (
              <li key={a.to}>
                <Button to={a.to} variant={i === 0 ? 'accent' : 'ghost'}>
                  {a.label}
                </Button>
              </li>
            ))}
          </ul>
        </div>

        <div className="ftr__cols" data-fx="stagger">
          {COLS.map((c) => (
            <nav key={c.title} aria-label={c.title} className="ftr__col">
              <h3 className="mono faint">{c.title}</h3>
              <ul>
                {c.links.map((l) => (
                  <li key={l.to}>
                    <Link to={l.to} className="ftr__link">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <nav aria-label="Follow" className="ftr__col">
            <h3 className="mono faint">Follow</h3>
            <ul>
              {SOCIALS.map((s) => (
                <li key={s.href}>
                  <a href={s.href} className="ftr__link" target="_blank" rel="noopener noreferrer">
                    {s.label} ↗<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="ftr__mark" aria-hidden="true">
          {'GENESIS'.split('').map((c, i) => (
            <span key={i} className="ftr__letter">
              {c}
            </span>
          ))}
        </div>

        <div className="ftr__bottom mono">
          <p>© {COPYRIGHT_YEAR} Genesis Hacks</p>
          <ul className="ftr__legal">
            <li>
              <Link to="/terms">Terms</Link>
            </li>
            <li>
              <Link to="/privacy">Privacy</Link>
            </li>
          </ul>
          <button type="button" onClick={toggleMotion} aria-pressed={reduced}>
            Reduce motion: {reduced ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            className="ftr__top-btn"
            onClick={() => {
              scrollToY(0)
              ScrollTrigger.refresh()
            }}
          >
            Back to hour zero ↑
          </button>
        </div>
      </div>
    </footer>
  )
}
