import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Page } from '../components/layout/Page'
import { PageHero } from '../components/layout/PageHero'
import { Button } from '../components/ui/Bits'
import { useFx } from '../lib/fx'
import { DELHI } from '../data/site'
import { two } from '../data/words'

const LINKS = [
  { to: DELHI.path, note: 'Our next event', label: `${DELHI.name} ${DELHI.edition}` },
  { to: '/partner', note: 'For companies', label: 'Sponsor an event' },
  { to: '/events', note: 'Everything we have run or partnered on', label: 'Events archive' },
  { to: '/contact', note: 'Email, phone or the form', label: 'Contact' },
]

export default function NotFound() {
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  // One 404.html answers every unknown address, so the address is filled in after mount.
  const [address, setAddress] = useState<string | null>(null)
  useEffect(() => setAddress(pathname), [pathname])
  useFx(ref)
  return (
    <Page theme="ink">
      <div ref={ref}>
        <PageHero
          theme="ink"
          eyebrow="404"
          title={'Page not\n*found.*'}
          lead={
            <>
              Nothing lives at {address ? <code className="mono mono--lc">{address}</code> : 'this address'}. It may have moved, or the link has a typo. Start again from the <Link className="ul" to="/">home page</Link> or look through the <Link className="ul" to="/events">events archive</Link>.
            </>
          }
          actions={
            <>
              <Button to="/" variant="accent">Back to home</Button>
              <Button to="/events" variant="ghost">Events archive</Button>
            </>
          }
        />
        <section className="section section--tight theme-ink" data-theme="ink">
          <div className="wrap rows" data-fx="stagger">
            {LINKS.map((l, i) => (
              <Link key={l.to} to={l.to} className="row row--3">
                <span className="row__n mono">{two(i + 1)}</span>
                <span className="row__title">{l.label}</span>
                <span className="row__meta">{l.note}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </Page>
  )
}
