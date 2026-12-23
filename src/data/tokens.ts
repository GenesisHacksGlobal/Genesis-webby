import { CONTACT } from './site'

/**
 * Long copy kept as JSON (the guide, the legal pages) writes contact details as {token}, and the
 * page fills them in from CONTACT, so moving a mailbox is one edit in site.json.
 */
export const CONTACT_TOKENS: Record<string, string> = {
  email: CONTACT.email,
  conduct: CONTACT.conduct,
  privacy: CONTACT.privacy,
  phone: CONTACT.phone,
  phoneHref: CONTACT.phoneHref,
  replyTime: CONTACT.replyTime,
}

/** Fills every {token} in every string of a JSON value. An unknown token throws, so a typo cannot reach a page. */
export function fillTokens<T>(value: T, tokens: Record<string, string>): T {
  if (typeof value === 'string')
    return value.replace(/\{(\w+)\}/g, (_, name: string) => {
      if (!(name in tokens)) throw new Error(`Unknown token {${name}} in "${value.slice(0, 60)}"`)
      return tokens[name]
    }) as T
  if (Array.isArray(value)) return value.map((v) => fillTokens(v, tokens)) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillTokens(v, tokens)])) as T
  return value
}
