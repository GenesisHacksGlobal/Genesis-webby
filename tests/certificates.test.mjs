/**
 * Certificate lookup: the table format, the command-line tool and the API handler.
 * Run with `npm run test:certificates`. No server, network or database is used.
 *
 * Every person here is invented: example.com addresses and made-up phone numbers. Keys are made
 * fresh on each run, apart from KNOWN_KEY, a counting sequence that protects nothing.
 */

import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { findColumns, parseCsv, peopleFromCsv, run } from '../scripts/certificates.mjs'

const require = createRequire(import.meta.url)
const cert = require('../api/_lib/certificates.js')
const certificate = require('../api/certificate.js')

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FIXTURE = path.join(REPO, 'tests', 'fixtures', 'participants.csv')

const newKey = () => randomBytes(32).toString('base64')
const KNOWN_KEY = Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString('base64')

/** The people `build` keeps from tests/fixtures/participants.csv. */
const PEOPLE = [
  { email: 'test1@example.com', phone: '9876543210', name: 'Test Person 1' },
  { email: 'test2@example.com', phone: '9123456780', name: 'Person, Test 2' },
  { email: 'test3@example.com', phone: '9000000003', name: 'Test Person Three' },
  { email: 'test6@example.com', phone: '9000000006', name: 'Test Person Six' },
]

/** The same people as a legacy table. */
const legacyTable = () => Object.fromEntries(PEOPLE.map((p) => [cert.innerHash(p.email, p.phone), p.name]))
const v2Table = (key) => cert.sealTable(legacyTable(), cert.parseKey(key).key)
const copy = (value) => JSON.parse(JSON.stringify(value))

/** Nothing printed or logged may hold a name, an address, a phone number, an id or the key. */
function assertPrivate(output, ...secrets) {
  const ids = PEOPLE.map((p) => cert.innerHash(p.email, p.phone))
  for (const secret of [...PEOPLE.flatMap((p) => [p.name, p.email, p.phone]), ...ids, ...secrets]) {
    assert.ok(!output.includes(secret), 'the output holds something private')
  }
  assert.doesNotMatch(output, /[0-9a-f]{64}/, 'the output holds an id')
}

// The API reads its settings from the environment. Start each run from a known one, so a
// developer's own Supabase settings are never used here.
const ENV = ['CERT_LOOKUP_KEY', 'SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'FORM_IP_SALT']
const savedEnv = Object.fromEntries(ENV.map((name) => [name, process.env[name]]))
beforeEach(() => ENV.forEach((name) => delete process.env[name]))
after(() => {
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
})

describe('normalisation', () => {
  it('ignores case and surrounding spaces in the email', () => {
    assert.equal(cert.normEmail('  Test@Example.COM '), 'test@example.com')
  })

  it('reads the usual ways to write one phone number as the same number', () => {
    for (const phone of ['+91 98765-43210', '09876543210', '9876543210', '+91 (98765) 43210', 9876543210]) {
      assert.equal(cert.normPhone(phone), '9876543210')
    }
  })

  it('gives one id for one person, however the pair is typed', () => {
    const ids = new Set([
      cert.innerHash('test@example.com', '9876543210'),
      cert.innerHash(' TEST@example.com', '+91 98765-43210'),
      cert.innerHash('Test@Example.com ', '09876543210'),
    ])
    assert.equal(ids.size, 1)
  })

  it('reads anything that is not text or a number as empty', () => {
    for (const value of [null, undefined, true, [], {}, { toString: 1 }]) {
      assert.equal(cert.normEmail(value), '')
      assert.equal(cert.normPhone(value), '')
    }
  })
})

describe('the key', () => {
  it('may be base64, URL-safe base64 or hex', () => {
    const bytes = randomBytes(32)
    for (const form of ['base64', 'base64url', 'hex']) {
      const parsed = cert.parseKey(`  ${bytes.toString(form)}\n`)
      assert.ok(parsed.ok, form)
      assert.deepEqual(parsed.key, bytes, form)
    }
  })

  it('is rejected when it is missing, malformed, short or one byte repeated', () => {
    const cases = {
      missing: [undefined, null, '', '   '],
      malformed: ['not a key', '"' + newKey() + '"', newKey().slice(0, 20) + '!' + newKey().slice(21)],
      short: [randomBytes(31).toString('base64'), randomBytes(31).toString('hex'), randomBytes(16).toString('hex'), 'password'],
      weak: ['a'.repeat(64), Buffer.alloc(32).toString('base64')],
    }
    for (const [problem, values] of Object.entries(cases)) {
      for (const value of values) {
        const parsed = cert.parseKey(value)
        assert.equal(parsed.ok, false, problem)
        assert.equal(parsed.problem, problem)
        if (value && value.trim()) assert.ok(!parsed.message.includes(value), 'the message repeats the key')
      }
    }
  })
})

describe('derivations', () => {
  // Worked out with another implementation (Python's hmac, hashlib and cryptography). If one of
  // these changes, every table already made stops working.
  const key = cert.parseKey(KNOWN_KEY).key
  const inner = '14d127c1dd5b576175ba2c0cab843cc86eb6db18a236773a467df4370bad6fca'
  const id = '5347d762c8505df87d63de480e5694db2a79650381b64aac809e97db0a2a7688'

  it('match known answers', () => {
    assert.equal(cert.innerHash('test@example.com', '9876543210'), inner)
    assert.equal(cert.deriveLookupId(key, inner), id)
    assert.equal(cert.deriveNameKey(key).toString('hex'), 'aaca7a101e7e55b8a45301c2b886159ed6610594d28fbb821fea122dfce05434')
    const iv = Buffer.from(Array.from({ length: 12 }, (_, i) => i))
    const sealed = cert.sealName(cert.deriveNameKey(key), id, 'Test Person 1', iv)
    assert.equal(sealed, 'AAECAwQFBgcICQoLthiEm5r-v49Egqek7pO3e7GwCamv7gzXr19gsPs')
    assert.equal(cert.openName(cert.deriveNameKey(key), id, sealed), 'Test Person 1')
  })
})

describe('sealed names', () => {
  const nameKey = cert.deriveNameKey(randomBytes(32))
  const id = 'ab'.repeat(32)

  it('open to the same text, in any script', () => {
    for (const name of ['Test Person 1', 'Person, Test 2', 'Tëst Pérsøn', 'टेस्ट पर्सन', 'T']) {
      assert.equal(cert.openName(nameKey, id, cert.sealName(nameKey, id, name)), name)
    }
  })

  it('differ each time, because the IV is random', () => {
    assert.notEqual(cert.sealName(nameKey, id, 'Test Person 1'), cert.sealName(nameKey, id, 'Test Person 1'))
  })

  it('do not open after any byte is changed', () => {
    const sealed = Buffer.from(cert.sealName(nameKey, id, 'Test Person 1'), 'base64url')
    for (let i = 0; i < sealed.length; i++) {
      const changed = Buffer.from(sealed)
      changed[i] ^= 1
      assert.equal(cert.openName(nameKey, id, changed.toString('base64url')), null, `byte ${i}`)
    }
  })

  it('do not open under another id or another key', () => {
    const sealed = cert.sealName(nameKey, id, 'Test Person 1')
    assert.equal(cert.openName(nameKey, 'cd'.repeat(32), sealed), null)
    assert.equal(cert.openName(cert.deriveNameKey(randomBytes(32)), id, sealed), null)
  })

  it('do not open when cut short, empty or not text', () => {
    const sealed = cert.sealName(nameKey, id, 'Test Person 1')
    for (const value of [sealed.slice(0, 20), sealed.slice(0, -4), '', 'not base64url!', null, 7, {}]) {
      assert.equal(cert.openName(nameKey, id, value), null)
    }
  })
})

describe('tables', () => {
  it('find everyone they were built from, and nobody else', () => {
    const key = newKey()
    const table = v2Table(key)
    for (const p of PEOPLE) assert.deepEqual(cert.lookup(table, p.email, p.phone, key), { status: 'found', name: p.name })
    assert.deepEqual(cert.lookup(table, 'nobody@example.com', '9876543210', key), { status: 'not_found' })
    // Two real people, but not a pair.
    assert.deepEqual(cert.lookup(table, PEOPLE[0].email, PEOPLE[1].phone, key), { status: 'not_found' })
  })

  it('find nothing with a wrong key', () => {
    const table = v2Table(newKey())
    const wrong = newKey()
    for (const p of PEOPLE) {
      const result = cert.lookup(table, p.email, p.phone, wrong)
      assert.equal(result.name, undefined)
      assert.deepEqual(result, { status: 'not_configured', problem: 'mismatch' })
    }
  })

  it('hold no name, address, phone number or version 1 id', () => {
    const table = v2Table(newKey())
    const file = JSON.stringify(table)
    for (const p of PEOPLE) {
      for (const secret of [p.name, p.email, p.phone, cert.innerHash(p.email, p.phone)]) assert.ok(!file.includes(secret))
    }
    assert.deepEqual(Object.keys(table), ['version', 'entries'])
    assert.equal(table.version, 2)
    assert.equal(Object.keys(table.entries).length, PEOPLE.length)
  })

  it('fail closed when a sealed name is changed or moved to another id', () => {
    const key = newKey()
    const id = (p) => cert.deriveLookupId(cert.parseKey(key).key, cert.innerHash(p.email, p.phone))
    const [a, b, c] = PEOPLE

    const moved = v2Table(key)
    moved.entries[id(a)] = moved.entries[id(b)]
    assert.deepEqual(cert.lookup(moved, a.email, a.phone, key), { status: 'open_failed' })
    assert.deepEqual(cert.lookup(moved, c.email, c.phone, key), { status: 'found', name: c.name })

    const changed = v2Table(key)
    const sealed = Buffer.from(changed.entries[id(a)], 'base64url')
    sealed[15] ^= 1
    changed.entries[id(a)] = sealed.toString('base64url')
    assert.deepEqual(cert.lookup(changed, a.email, a.phone, key), { status: 'open_failed' })
  })

  it('still work in the legacy format, with or without a key', () => {
    for (const p of PEOPLE) {
      assert.deepEqual(cert.lookup(legacyTable(), p.email, `+91 ${p.phone}`, undefined), { status: 'found', name: p.name })
      assert.deepEqual(cert.lookup(legacyTable(), p.email, p.phone, newKey()), { status: 'found', name: p.name })
    }
    assert.deepEqual(cert.lookup(legacyTable(), 'nobody@example.com', '9876543210'), { status: 'not_found' })
  })

  it('are not configured without a usable key', () => {
    const table = v2Table(newKey())
    const [p] = PEOPLE
    assert.deepEqual(cert.lookup(table, p.email, p.phone, undefined), { status: 'not_configured', problem: 'missing' })
    assert.deepEqual(cert.lookup(table, p.email, p.phone, 'password'), { status: 'not_configured', problem: 'short' })
  })

  it('are recognised by shape', () => {
    assert.equal(cert.tableFormat(legacyTable()), 'legacy')
    assert.equal(cert.tableFormat(v2Table(newKey())), 'v2')
    for (const broken of [null, [], 'text', { version: 3, entries: {} }, { version: 2 }, { version: 2, entries: [] }]) {
      assert.equal(cert.tableFormat(broken), 'invalid')
      assert.equal(cert.lookup(broken, 'test1@example.com', '9876543210', newKey()).status, 'not_configured')
    }
  })
})

describe('CSV', () => {
  const fields = (text) => parseCsv(text).map((r) => r.fields)

  it('reads a byte order mark, quoted commas, doubled quotes and line breaks inside quotes', () => {
    assert.deepEqual(fields('\ufeffemail,name\r\na@example.com,"Person, Test ""T"""\r\nb@example.com,"Test\nPerson"\r\n'), [
      ['email', 'name'],
      ['a@example.com', 'Person, Test "T"'],
      ['b@example.com', 'Test\nPerson'],
    ])
  })

  it('reads any line ending, skips blank lines and keeps line numbers', () => {
    assert.deepEqual(parseCsv('a,b\n\n1,2\r3,\r\n,\n"4\n4",5'), [
      { line: 1, fields: ['a', 'b'] },
      { line: 3, fields: ['1', '2'] },
      { line: 4, fields: ['3', ''] },
      { line: 6, fields: ['4\n4', '5'] },
    ])
  })

  it('names the line of a quoting mistake, and never the text on it', () => {
    for (const [text, line] of [['a,b\n1,"Test Person', 2], ['a,b\n1,2\n3,"Test" Person', 3], ['a\nTest "Person"', 2]]) {
      assert.throws(() => parseCsv(text), (err) => err.message.includes(`line ${line}`) && !err.message.includes('Person'))
    }
  })

  it('finds the columns by name, in any order and case', () => {
    assert.deepEqual(findColumns(['Team Name', ' PHONE ', 'Participant Name', 'Email']), { email: 3, phone: 1, name: 2 })
    assert.throws(() => findColumns(['email', 'phone', 'Team Name']), /no name column/)
    assert.throws(() => findColumns(['email', 'phone', 'phone', 'name']), /more than one phone column/)
  })

  it('reports rows it cannot use, repeats and changed names by line number', () => {
    const { byInner, rows, warnings } = peopleFromCsv(parseCsv(readFileSync(FIXTURE, 'utf8')))
    assert.equal(rows, 8)
    assert.deepEqual(byInner, legacyTable())
    assert.deepEqual(warnings, {
      noEmail: [5],
      noPhone: [6],
      noName: [],
      duplicates: ['7 (same email and phone as line 2)'],
      conflicts: ['9 (same email and phone as line 8)'],
    })
  })
})

describe('the command line', () => {
  let dir
  before(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'certificates-'))
  })
  after(() => rmSync(dir, { recursive: true, force: true }))

  const file = (name) => path.join(dir, name)
  const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'))
  const write = (name, data) => {
    writeFileSync(file(name), typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data))
    return file(name)
  }
  function cli(args, key) {
    const lines = []
    const code = run(args, { env: key === undefined ? {} : { CERT_LOOKUP_KEY: key }, out: (s) => lines.push(s), warn: (s) => lines.push(s) })
    return { code, output: lines.join('\n') }
  }

  it('builds a table that finds every participant, and prints nothing private', () => {
    const key = newKey()
    const { code, output } = cli(['build', FIXTURE, file('built.json')], key)
    assert.equal(code, 0, output)
    for (const p of PEOPLE) assert.equal(cert.lookup(read('built.json'), p.email, p.phone, key).name, p.name)
    assert.match(output, /1 row skipped, no valid email: line 5\./)
    assert.match(output, /1 row skipped, no 10-digit phone number: line 6\./)
    assert.match(output, /1 row skipped, already listed: line 7 /)
    assert.match(output, /1 row with a different name .*: line 9 /)
    assert.match(output, /Read 8 rows\. Wrote a version 2 table with 4 entries/)
    assertPrivate(output, key)
  })

  it('rekeys a legacy table to the same entries `build` makes from the CSV', () => {
    const key = newKey()
    assert.equal(cli(['build', FIXTURE, file('from-csv.json')], key).code, 0)
    const { code, output } = cli(['rekey', write('legacy.json', legacyTable()), file('rekeyed.json')], key)
    assert.equal(code, 0, output)
    assertPrivate(output, key)

    // The sealed text differs, because each IV is random. The ids and the opened names must not.
    const nameKey = cert.deriveNameKey(cert.parseKey(key).key)
    const open = (table) => Object.entries(table.entries).map(([id, sealed]) => [id, cert.openName(nameKey, id, sealed)])
    assert.deepEqual(open(read('rekeyed.json')), open(read('from-csv.json')))
    assert.equal(open(read('rekeyed.json')).every(([, name]) => name), true)
  })

  it('rekeys in place, and refuses to rekey a table twice', () => {
    const key = newKey()
    const table = write('in-place.json', legacyTable())
    assert.equal(cli(['rekey', table, table], key).code, 0)
    assert.equal(cert.lookup(read('in-place.json'), PEOPLE[0].email, PEOPLE[0].phone, key).name, PEOPLE[0].name)
    const again = cli(['rekey', table, table], key)
    assert.equal(again.code, 1)
    assert.match(again.output, /already a version 2 table/)
  })

  it('checks a table and prints counts only', () => {
    const key = newKey()
    const legacy = cli(['check', write('check-legacy.json', legacyTable())])
    assert.deepEqual(legacy, { code: 0, output: 'Format: legacy (unkeyed). Convert it with `rekey`.\nEntries: 4' })

    const table = write('check-v2.json', v2Table(key))
    const withKey = cli(['check', table], key)
    assert.equal(withKey.code, 0)
    assert.match(withKey.output, /version 2[\s\S]*Entries: 4\n.*4 of 4$/)
    const noKey = cli(['check', table])
    assert.equal(noKey.code, 0)
    assert.match(noKey.output, /Entries: 4\nCERT_LOOKUP_KEY is not set/)
    const wrongKey = cli(['check', table], newKey())
    assert.equal(wrongKey.code, 1)
    assert.match(wrongKey.output, /no name opens with this key/)
    for (const { output } of [legacy, withKey, noKey, wrongKey]) assertPrivate(output, key)
  })

  it('fails the check on a damaged table', () => {
    const table = v2Table(newKey())
    table.entries['not an id'] = 'x'
    for (const [name, data] of [['bad-entry.json', table], ['bad-legacy.json', { 'not an id': '' }], ['bad-shape.json', []], ['bad-json.json', '{"version": 2, Test Person']]) {
      const { code, output } = cli(['check', write(name, data)])
      assert.equal(code, 1, name)
      assert.ok(!output.includes('Test Person'), 'the message quotes the file')
    }
  })

  it('refuses a CSV inside the repository, directly or through a link', () => {
    const inside = path.join(REPO, 'package.json')
    symlinkSync(inside, file('link.csv'))
    for (const csv of [inside, file('link.csv')]) {
      const { code, output } = cli(['build', csv, file('refused.json')], newKey())
      assert.equal(code, 1)
      assert.match(output, /inside the repository/)
    }
    assert.throws(() => read('refused.json'))
  })

  it('refuses a CSV that is not UTF-8, and never writes over the CSV', () => {
    const latin1 = write('latin1.csv', Buffer.from('email,phone,name\ntest1@example.com,9876543210,T\xebst Person\n', 'latin1'))
    assert.match(cli(['build', latin1, file('latin1.json')], newKey()).output, /not UTF-8/)
    const csv = write('own.csv', 'email,phone,name\ntest1@example.com,9876543210,Test Person 1\n')
    assert.equal(cli(['build', csv, csv], newKey()).code, 1)
    assert.match(readFileSync(csv, 'utf8'), /^email,phone,name\n/)
  })

  it('writes nothing without a usable key', () => {
    for (const key of [undefined, 'password', 'a'.repeat(64)]) {
      for (const args of [['build', FIXTURE, file('no-key.json')], ['rekey', write('no-key-legacy.json', legacyTable()), file('no-key.json')]]) {
        const { code, output } = cli(args, key)
        assert.equal(code, 1)
        assert.match(output, /CERT_LOOKUP_KEY/)
        assert.ok(key === undefined || !output.includes(key))
      }
    }
    assert.throws(() => read('no-key.json'))
  })

  it('never takes the key as an argument, and prints usage on bad input', () => {
    const key = newKey()
    for (const args of [[], ['nope'], ['check'], ['rekey', 'a.json'], ['rekey', 'a.json', 'b.json', key], ['build', 'a.csv', 'b.json', '--key', key], ['check', 'a.json', `--key=${key}`]]) {
      const { code, output } = cli(args)
      assert.equal(code, 2, args[0])
      assert.match(output, /Usage:/)
      assert.ok(!output.includes(key))
    }
    assert.equal(cli(['--help']).code, 0)
  })
})

describe('the API', () => {
  const EVENT = 'test-event'
  const NOT_VERIFIED = { ok: false, error: 'not_verified', message: 'We could not verify those details.' }
  const NOT_CONFIGURED = { ok: false, error: 'not_configured' }

  /** A handler with its own table, limits and log. */
  function api(table) {
    const logged = []
    const handler = certificate.createHandler({ events: { [EVENT]: () => table }, log: { error: (line) => logged.push(line) } })
    return { handler, logged }
  }

  /** One request, as Vercel would pass it, and the answer. */
  async function send(handler, body, { method = 'POST', ip = '203.0.113.1', headers = {} } = {}) {
    const req = { method, headers: { 'x-forwarded-for': ip, ...headers }, body }
    const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(text) { this.body = text } }
    await handler(req, res)
    return { status: res.statusCode, headers: res.headers, body: res.body ? JSON.parse(res.body) : null }
  }
  const ask = (p, extra) => ({ event: EVENT, email: p.email, phone: p.phone, ...extra })

  it('finds a participant in a legacy table, without a key', async () => {
    const { handler, logged } = api(legacyTable())
    for (const phone of ['9876543210', '09876543210', '+91 98765-43210']) {
      const res = await send(handler, ask(PEOPLE[0], { email: ' TEST1@Example.com ', phone }))
      assert.equal(res.status, 200)
      assert.deepEqual(res.body, { ok: true, name: 'Test Person 1' })
    }
    assert.deepEqual(logged, [])
  })

  it('finds a participant in a version 2 table with its key', async () => {
    const key = newKey()
    process.env.CERT_LOOKUP_KEY = key
    const { handler, logged } = api(v2Table(key))
    for (const p of PEOPLE) assert.deepEqual((await send(handler, ask(p))).body, { ok: true, name: p.name })
    assert.deepEqual(logged, [])
  })

  it('gives a wrong pair and a malformed pair the same answer, in both formats', async () => {
    const key = newKey()
    process.env.CERT_LOOKUP_KEY = key
    for (const table of [legacyTable(), v2Table(key)]) {
      const { handler } = api(table)
      const asks = [
        { email: 'nobody@example.com', phone: '9876543210' },
        { email: PEOPLE[0].email, phone: PEOPLE[1].phone },
        { email: 'not an email', phone: '9876543210' },
        { email: PEOPLE[0].email, phone: '12345' },
        { email: '', phone: '' },
        {},
        { email: { toString: 1 }, phone: ['9876543210'] },
      ]
      for (const a of asks) {
        const res = await send(handler, { event: EVENT, ...a })
        assert.equal(res.status, 404)
        assert.deepEqual(res.body, NOT_VERIFIED)
      }
    }
  })

  it('answers not_configured for a version 2 table without the right key, and logs why once', async () => {
    const key = newKey()
    const table = v2Table(key)
    const cases = [
      [undefined, /is not set/],
      ['password', /fewer than 32 bytes/],
      ['not a key', /not valid base64 or hex/],
      [newKey(), /not the key the table was made with/],
    ]
    for (const [value, reason] of cases) {
      if (value === undefined) delete process.env.CERT_LOOKUP_KEY
      else process.env.CERT_LOOKUP_KEY = value
      const { handler, logged } = api(table)
      for (const p of PEOPLE) {
        const res = await send(handler, ask(p))
        assert.equal(res.status, 503)
        assert.deepEqual(res.body, NOT_CONFIGURED)
      }
      assert.equal(logged.length, 1)
      assert.match(logged[0], reason)
      assertPrivate(logged[0], key, ...(value ? [value] : []))
    }
  })

  it('answers not_configured for a table it cannot read', async () => {
    process.env.CERT_LOOKUP_KEY = newKey()
    const res = await send(api({ version: 3, entries: {} }).handler, ask(PEOPLE[0]))
    assert.equal(res.status, 503)
    assert.deepEqual(res.body, NOT_CONFIGURED)
  })

  it('treats a damaged entry as no match, and logs it', async () => {
    const key = newKey()
    process.env.CERT_LOOKUP_KEY = key
    const table = v2Table(key)
    const id = (p) => cert.deriveLookupId(cert.parseKey(key).key, cert.innerHash(p.email, p.phone))
    table.entries[id(PEOPLE[0])] = table.entries[id(PEOPLE[1])]
    const { handler, logged } = api(table)

    const res = await send(handler, ask(PEOPLE[0]))
    assert.equal(res.status, 404)
    assert.deepEqual(res.body, NOT_VERIFIED)
    assert.equal(logged.length, 1)
    assert.match(logged[0], /did not open/)
    assertPrivate(logged[0], key)
    assert.equal((await send(handler, ask(PEOPLE[2]))).body.name, PEOPLE[2].name)
  })

  it('limits tries per email and per IP address', async () => {
    const { handler } = api(legacyTable())
    const tooMany = { ok: false, error: 'too_many_attempts', message: 'Too many attempts. Please try again later.' }

    for (let i = 0; i < 6; i++) assert.equal((await send(handler, ask(PEOPLE[0]), { ip: `198.51.100.${i}` })).status, 200)
    const byEmail = await send(handler, ask(PEOPLE[0]), { ip: '198.51.100.99' })
    assert.equal(byEmail.status, 429)
    assert.deepEqual(byEmail.body, tooMany)

    for (let i = 0; i < 15; i++) assert.equal((await send(handler, { event: EVENT, email: `p${i}@example.com`, phone: '9000000000' })).status, 404)
    assert.equal((await send(handler, ask(PEOPLE[1]))).status, 429)
    assert.equal((await send(handler, ask(PEOPLE[1]), { ip: '198.51.100.50' })).status, 200)
  })

  it('does not count not_configured answers against an email', async () => {
    const key = newKey()
    const { handler } = api(v2Table(key))
    for (let i = 0; i < 10; i++) assert.equal((await send(handler, ask(PEOPLE[0]), { ip: `198.51.100.${i}` })).status, 503)
    process.env.CERT_LOOKUP_KEY = key
    assert.equal((await send(handler, ask(PEOPLE[0]))).status, 200)
  })

  it('keeps its other answers and headers', async () => {
    const { handler } = api(legacyTable())
    const options = await send(handler, undefined, { method: 'OPTIONS' })
    assert.equal(options.status, 204)
    assert.equal(options.body, null)
    assert.equal((await send(handler, undefined, { method: 'GET' })).status, 405)
    for (const event of ['unknown', 'constructor', '__proto__', undefined, 7]) {
      const res = await send(handler, ask(PEOPLE[0], { event }))
      assert.equal(res.status, 404)
      assert.equal(res.body.error, 'unknown_event')
    }
    for (const body of ['{not json', 'null', '[]', '7']) {
      const res = await send(handler, body, { ip: '203.0.113.2' })
      assert.equal(res.status, 400)
      assert.deepEqual(res.body, NOT_VERIFIED)
    }

    const ours = await send(handler, ask(PEOPLE[0]), { headers: { origin: 'https://www.genesishacks.com' } })
    assert.equal(ours.headers['access-control-allow-origin'], 'https://www.genesishacks.com')
    assert.equal(ours.headers['cache-control'], 'no-store')
    const other = await send(handler, ask(PEOPLE[0]), { headers: { origin: 'https://example.com' } })
    assert.equal(other.headers['access-control-allow-origin'], undefined)
  })

  it('is what Vercel runs: the default export is the handler', async () => {
    assert.equal(typeof certificate, 'function')
    const res = await send(certificate, { event: 'unknown', email: 'test@example.com', phone: '9876543210' })
    assert.equal(res.status, 404)
    assert.equal(res.body.error, 'unknown_event')
  })
})
