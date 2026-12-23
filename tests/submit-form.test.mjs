/**
 * Form intake: who a /contact message is from, and the 18-or-older confirmation.
 * Run with `npm run test:forms`. No server, network or database is used: `fetch` is replaced
 * by a stand-in for Supabase that records what it is sent. Every sender is invented.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { after, beforeEach, describe, it } from 'node:test'

const require = createRequire(import.meta.url)
const submitForm = require('../api/submit-form.js')
const legacyContact = require('../api/contact.js')
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

// The API reads its settings from the environment. Set them all, so a developer's own are never used.
const ENV = {
  SUPABASE_URL: 'https://db.example.com',
  SUPABASE_SERVICE_ROLE_KEY: 'not-a-real-key',
  NEXT_PUBLIC_SUPABASE_URL: undefined,
  SUPABASE_SECRET_KEY: undefined,
  FORM_IP_SALT: undefined,
  GOOGLE_SHEETS_WEBHOOK_URL: undefined,
  REACT_APP_GOOGLE_SHEETS_WEBHOOK_URL: undefined,
  RESEND_API_KEY: undefined,
}
const savedEnv = Object.fromEntries(Object.keys(ENV).map((name) => [name, process.env[name]]))
const savedFetch = globalThis.fetch
const setEnv = (values) => {
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
}

/** Every request since the test began. */
let requests = []
beforeEach(() => {
  setEnv(ENV)
  requests = []
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    requests.push({ method, url: String(url), body })
    if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': '*/0' } })
    return new Response('[{"id":"row-1"}]', { status: 201 })
  }
})
after(() => {
  setEnv(savedEnv)
  globalThis.fetch = savedFetch
})

/** One request, as Vercel would pass it: the answer, and the row it stored, if any. */
async function send(body, handler = submitForm) {
  const before = requests.length
  const req = { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.1', 'user-agent': 'test' }, body }
  const res = { statusCode: 200, setHeader() {}, end(text) { this.body = text } }
  await handler(req, res)
  const insert = requests.slice(before).find((r) => r.method === 'POST')
  return { status: res.statusCode, body: JSON.parse(res.body), row: insert ? JSON.parse(insert.body) : null }
}

const SENDER = { name: 'Test Person', email: 'test@example.com', message: 'A message long enough to send.' }
const contact = (role, extra) => ({ ...SENDER, formType: 'contact', role, ...extra })

/** The forms students fill in, as the site sends them, without the confirmation. */
const STUDENT_FORMS = {
  'contact, as a student': contact('Student or campus community'),
  'contact, as an organiser': contact('Organiser of a hackathon'),
  'contact, as someone else': contact('Other'),
  collaborate: { ...SENDER, formType: 'collaborate', collaborationType: 'Co-host a hackathon' },
  'event partner application': { ...SENDER, formType: 'collaborate', application: 'event_partner', role: 'Lead organiser' },
  crew: { ...SENDER, formType: 'work_with_us', areaOfWork: 'Design' },
  'Delhi interest': { ...SENDER, formType: 'delhi_interest', tracks: ['Agentic AI'] },
}
/** The forms companies fill in. They are not asked. */
const COMPANY_FORMS = {
  'contact, as a company': contact('Company / brand'),
  partner: { ...SENDER, formType: 'partner', partnershipType: 'Event sponsorship' },
  'partner, under its old name': { ...SENDER, formType: 'partner_collaborate' },
}

describe('the 18-or-older confirmation', () => {
  for (const [form, data] of Object.entries(STUDENT_FORMS)) {
    it(`is required on: ${form}`, async () => {
      for (const value of [undefined, null, false, 'true', 'on', 1, {}, [true]]) {
        const res = await send({ ...data, age_confirmed: value })
        assert.equal(res.status, 400)
        assert.deepEqual(res.body, { ok: false, error: 'age_not_confirmed' })
      }
      assert.deepEqual(requests, [], 'something was stored or looked up')

      const res = await send({ ...data, age_confirmed: true })
      assert.equal(res.status, 200)
      assert.equal(res.row.payload.age_confirmed, true)
    })
  }

  for (const [form, data] of Object.entries(COMPANY_FORMS)) {
    it(`is not asked of, or recorded for: ${form}`, async () => {
      for (const extra of [{}, { age_confirmed: true }, { age_confirmed: 'yes' }]) {
        const res = await send({ ...data, ...extra })
        assert.equal(res.status, 200)
        assert.ok(!('age_confirmed' in res.row.payload))
      }
    })
  }

  it('is required on, and kept for, an event partner application', async () => {
    const data = { ...SENDER, formType: 'partner', application: 'event_partner' }
    assert.deepEqual((await send(data)).body, { ok: false, error: 'age_not_confirmed' })
    const res = await send({ ...data, age_confirmed: true })
    assert.equal(res.status, 200)
    assert.equal(res.row.payload.age_confirmed, true)
  })

  it('cannot be skipped by claiming to be a company on another form', async () => {
    for (const formType of ['collaborate', 'work_with_us', 'delhi_interest']) {
      const res = await send({ ...SENDER, formType, role: 'Company / brand' })
      assert.deepEqual(res.body, { ok: false, error: 'age_not_confirmed' })
    }
  })

  it('is kept even when a form sends more fields than the payload holds', async () => {
    const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`field${i}`, 'x']))
    const { row } = await send({ ...many, ...STUDENT_FORMS.crew, age_confirmed: true })
    assert.equal(row.payload.age_confirmed, true)
  })
})

describe('who a /contact message is from', () => {
  it('must be one of the four options', async () => {
    for (const role of [undefined, null, '', '  ', 'Choose one', 'Someone else', 'company / brand', 0, true, ['Other'], {}]) {
      const res = await send(contact(role, { age_confirmed: true }))
      assert.equal(res.status, 400)
      assert.deepEqual(res.body, { ok: false, error: 'invalid_role' })
    }
    assert.deepEqual(requests, [])
  })

  it('is stored as it was chosen', async () => {
    for (const role of submitForm.CONTACT_ROLES) {
      const { status, row } = await send(contact(role, { age_confirmed: true }))
      assert.equal(status, 200)
      assert.equal(row.payload.role, role)
    }
  })

  it('has the same options in the form', () => {
    const form = read('src/components/forms/InquiryForm.tsx')
    const company = form.match(/const COMPANY = '([^']+)'/)[1]
    const others = [...form.match(/const ROLES = \[COMPANY, ([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    assert.deepEqual([company, ...others], [...submitForm.CONTACT_ROLES])
  })
})

describe('the rest of the intake', () => {
  it('stores only columns the table has', async () => {
    const table = read('supabase/migrations/20261013120000_form_submissions.sql').match(/create table if not exists public\.form_submissions \(([\s\S]*?)\n\);/)[1]
    const columns = [...table.matchAll(/^ {2}([a-z_]+) /gm)].map((m) => m[1])
    assert.ok(columns.includes('payload'))
    for (const data of Object.values({ ...STUDENT_FORMS, ...COMPANY_FORMS })) {
      const { row } = await send({ ...data, age_confirmed: true })
      assert.deepEqual(Object.keys(row).filter((k) => !columns.includes(k)), [])
    }
  })

  it('applies the same rules at the old /api/contact address', async () => {
    const { formType, ...message } = contact('Other')
    assert.equal(formType, 'contact')
    assert.deepEqual((await send(message, legacyContact)).body, { ok: false, error: 'age_not_confirmed' })
    assert.deepEqual((await send({ ...message, role: undefined }, legacyContact)).body, { ok: false, error: 'invalid_role' })
    // Naming another form does not get round them.
    assert.deepEqual((await send({ ...message, formType: 'partner' }, legacyContact)).body, { ok: false, error: 'age_not_confirmed' })
    assert.equal((await send({ ...message, age_confirmed: true }, legacyContact)).status, 200)
    assert.equal((await send({ ...message, role: 'Company / brand' }, legacyContact)).status, 200)
  })

  it('still lets bots think they got through, and stores nothing', async () => {
    const res = await send({ ...STUDENT_FORMS.crew, company_website_confirm: 'https://example.com' })
    assert.deepEqual([res.status, res.body], [200, { ok: true }])
    assert.deepEqual(requests, [])
  })

  it('has a message in the forms for each new error', () => {
    const forms = read('src/lib/forms.ts')
    for (const code of ['invalid_role', 'age_not_confirmed']) assert.match(forms, new RegExp(`^ {2}${code}: `, 'm'))
  })
})
