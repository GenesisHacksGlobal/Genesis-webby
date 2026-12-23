import { CONTACT, DELHI, EVENT_TOTALS, HEADLINE, PUNE } from './site'

/**
 * The footer's opening block changes with the page it closes. Sponsor pages keep "Partner with
 * Genesis."; pages for builders, crew, organisers and readers of the small print get their own
 * line and a link or contact that fits. Each route picks its copy with `footer` in routes.ts;
 * routes without one get 'sponsor'.
 */
export type FooterKind = 'sponsor' | 'crew' | 'team' | 'conduct' | 'organiser' | 'guide' | 'privacy' | 'terms' | 'participant' | 'lost'

export type FooterCopy = {
  /** Mono line above the heading. */
  kicker: string
  /** The heading. *Words in asterisks* are set in the italic serif. */
  title: string
  /** Which CONTACT address the footer shows. */
  mail: 'email' | 'conduct' | 'privacy'
  /** Show CONTACT.phone under the address. */
  phone: boolean
  /** The line under the contact. */
  note: string
  /** One or two buttons. The first is the accent button. */
  actions: Array<{ to: string; label: string }>
}

const reply = `We reply ${CONTACT.replyTime}.`

export const FOOTERS: Record<FooterKind, FooterCopy> = {
  sponsor: {
    kicker: `Sponsoring ${DELHI.name} ${DELHI.edition}?`,
    title: 'Partner with *Genesis.*',
    mail: 'email',
    phone: true,
    note: reply,
    actions: [
      { to: '/partner', label: 'Sponsor an event' },
      { to: DELHI.path, label: `About Delhi ${DELHI.edition}` },
    ],
  },
  crew: {
    kicker: 'Join the crew',
    title: 'Want to help run *the next one?*',
    mail: 'email',
    phone: false,
    note: reply,
    actions: [
      { to: '/careers#apply', label: 'Tell us about you' },
      { to: '/careers#areas', label: 'Ways to join' },
    ],
  },
  team: {
    kicker: 'Core team',
    title: 'Want to talk to *the team?*',
    mail: 'email',
    phone: true,
    note: reply,
    actions: [
      { to: '/contact', label: 'Contact' },
      { to: '/careers', label: 'Ways to join' },
    ],
  },
  conduct: {
    kicker: 'Code of conduct',
    title: 'Something wrong *at an event?*',
    mail: 'conduct',
    phone: true,
    note: `At an event, tell any organiser straight away. ${reply}`,
    actions: [
      { to: '/values#code-of-conduct', label: 'Read the code of conduct' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  organiser: {
    kicker: 'Running a student hackathon?',
    title: 'Bring Genesis to *your event.*',
    mail: 'email',
    phone: true,
    note: reply,
    actions: [
      { to: '/collaborate#collaborate-form', label: 'Send an idea' },
      { to: '/partner?form=event#partner-form', label: 'Event partner application' },
    ],
  },
  guide: {
    kicker: 'Organiser guide',
    title: 'Something missing from *the guide?*',
    mail: 'email',
    phone: false,
    note: `Tell us which topic you need next. ${reply}`,
    actions: [
      { to: '/guide#all-guides', label: 'All guides' },
      { to: '/collaborate', label: 'Work with Genesis' },
    ],
  },
  privacy: {
    kicker: 'Privacy policy',
    title: 'Questions about *your data?*',
    mail: 'privacy',
    phone: false,
    note: reply,
    actions: [
      { to: '/terms', label: 'Terms of service' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  terms: {
    kicker: 'Terms of service',
    title: 'Questions about *these terms?*',
    mail: 'email',
    phone: true,
    note: reply,
    actions: [
      { to: '/privacy', label: 'Privacy policy' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  participant: {
    kicker: PUNE.name,
    title: 'Trouble with *your certificate?*',
    mail: 'email',
    phone: false,
    note: reply,
    actions: [
      { to: PUNE.path, label: 'Pune recap' },
      { to: '/gallery', label: 'Photos' },
    ],
  },
  lost: {
    kicker: 'Page not found',
    title: 'Followed a *broken link?*',
    mail: 'email',
    phone: false,
    note: `Tell us where you found it. ${reply}`,
    actions: [
      { to: '/', label: 'Back to home' },
      { to: '/events', label: 'Events archive' },
    ],
  },
}

const yearIn = (s: string) => Number(/\b(?:19|20)\d{2}\b/.exec(s)?.[0] ?? 0)
/**
 * The year in the copyright line: the newest year in the site's own records (the latest archived
 * event and the date of the headline figures), so it moves forward when the content does. It is
 * never read from the clock, so the prerendered page and the browser print the same year.
 */
export const COPYRIGHT_YEAR = Math.max(yearIn(EVENT_TOTALS.latestIso), yearIn(HEADLINE.asOf))
