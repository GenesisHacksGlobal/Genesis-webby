import { DELHI } from './site'

/** Small helpers that turn data into words, so a count or a date is never typed into a sentence. */

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
/** A count as a word: 6 → 'six'. Past ten it stays in digits. */
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n)
/** A count with its noun: countOf(6, 'track') → 'six tracks'. */
export const countOf = (n: number, noun: string) => `${numberWord(n)} ${noun}${n === 1 ? '' : 's'}`
/** 'six rules' → 'Six rules' */
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** An ordinal label: 3 → '03'. */
export const two = (n: number) => String(n).padStart(2, '0')

/** DELHI.when mid-sentence: a leading 'Late' or 'Mid' goes lower-case; a month name keeps its capital. */
export const delhiWhen = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(DELHI.when) ? DELHI.when : DELHI.when.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
/** The year of DELHI.edition in two digits, for "Delhi '27". */
export const delhiYY = DELHI.edition.slice(-2)
export const delhiShort = `Delhi '${delhiYY}`
/** The event and its year for a <Rich> heading, city and year in the serif: 'Hackers Occupied *Delhi 2027?*' */
export const delhiRich = (end = '') => `${DELHI.name} ${DELHI.edition}${end}`.replace(/\S+ \S+$/, '*$&*')
