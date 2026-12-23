/**
 * The rules on /values ("How we run events") and the code of conduct under them.
 * routes.ts counts RULES for the menu note, and the page counts them for its heading,
 * so the number of rules is never typed by hand.
 */
export type Rule = { title: string; line: string }

export const RULES: Rule[] = [
  { title: 'Working builds over slides', line: 'Judges at events we run score what a team built during the event. A demo that works beats a polished pitch deck.' },
  { title: 'Build in public', line: 'We encourage teams to share their code, write up what broke, and keep their projects online after the event.' },
  { title: 'Open to anyone who builds', line: 'You do not need a computer science degree or a famous college. First-timers, designers and self-taught developers are welcome at every event we run.' },
  { title: 'Numbers we can back up', line: 'We only publish figures we can source, and we say when a number is a projection rather than a result.' },
  { title: 'Help each other', line: 'Mentors, organisers and other teams are there to get you unstuck. Asking early is encouraged.' },
  { title: 'Leave it better', line: "We respect venues, mentors' time and other people's work, and we clean up after ourselves." },
]

export const CODE_OF_CONDUCT: Rule[] = [
  { title: "Credit other people's work", line: "Name the libraries, APIs and teammates you used. Submitting someone else's work as your own is not allowed." },
  { title: 'Critique the work, not the person', line: 'Challenge ideas and code directly, and stay kind to the people behind them.' },
  { title: 'Say when you do not know', line: 'Nobody knows everything at 3 AM. Asking is how teams finish.' },
  { title: 'No harassment, ever', line: 'Harassment, discrimination and gatekeeping are not tolerated at any Genesis event, online or offline.' },
]
