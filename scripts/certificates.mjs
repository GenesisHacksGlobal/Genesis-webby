#!/usr/bin/env node
/**
 * Certificate lookup tables (api/_data/<event>.json): build, convert and check them.
 *
 *   npm run certificates -- rekey <legacy.json> <out.json>       legacy (unkeyed) table to version 2
 *   npm run certificates -- build <participants.csv> <out.json>  participant CSV to version 2
 *   npm run certificates -- check <table.json>                   format and counts only
 *
 * The key comes from CERT_LOOKUP_KEY in the environment, never from an argument. .env.example says
 * how to make one and where to set it. To keep it out of your shell history, paste it into
 *
 *   read -rs CERT_LOOKUP_KEY && export CERT_LOOKUP_KEY
 *
 * To convert a table in place, give `rekey` the same path twice, then run `check` on it.
 *
 * The CSV needs email, phone and name columns ("Participant Name" also works), saved as UTF-8.
 * Raw participant data must stay outside this repository: `build` refuses a CSV inside it, except
 * the synthetic fixtures under tests/fixtures/.
 *
 * Nothing here prints a name, email, phone or id. Warnings give CSV line numbers and counts.
 * The table format and the crypto live in api/_lib/certificates.js, shared with the API and tests.
 */

import { createRequire } from 'node:module'
import { readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const cert = require('../api/_lib/certificates.js')

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FIXTURES = path.join('tests', 'fixtures')

export const USAGE = `Usage:
  node scripts/certificates.mjs rekey <legacy.json> <out.json>
  node scripts/certificates.mjs build <participants.csv> <out.json>
  node scripts/certificates.mjs check <table.json>

rekey  converts a legacy (unkeyed) table to version 2. The two paths may be the same.
build  makes a version 2 table from a CSV with email, phone and name columns.
check  validates a table and prints counts only. With the key set, it also counts the names that open.

The key is read from the CERT_LOOKUP_KEY environment variable only (base64 or hex, at least
32 bytes). Generate one with: openssl rand -base64 32`

/** A failure the user can act on: printed without a stack trace. */
export class CliError extends Error {
  constructor(message, code = 1) {
    super(message)
    this.code = code
  }
}

/* ─── CSV ─────────────────────────────────────────────────────────────── */

/**
 * RFC 4180 CSV: quoted fields may hold commas, quotes ("") and line breaks; CRLF, LF or CR end a
 * record; a leading byte order mark is dropped; blank lines are skipped. Returns
 * [{ line, fields }], where line is the 1-based line the record starts on. Malformed quoting is
 * an error that names the line, never its content.
 */
export function parseCsv(text) {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const records = []
  let fields = []
  let field = ''
  let line = 1
  let start = 1
  let quoted = false
  let closed = false // just closed a quoted field: only spaces, a comma or a line break may follow

  const endField = () => {
    fields.push(field)
    field = ''
    closed = false
  }
  const endRecord = () => {
    endField()
    if (fields.some((f) => f.trim() !== '')) records.push({ line: start, fields })
    fields = []
  }

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
          closed = true
        }
      } else {
        if (c === '\n') line++
        field += c
      }
      continue
    }
    if (c === ',') {
      endField()
    } else if (c === '\r' || c === '\n') {
      endRecord()
      if (c === '\r' && src[i + 1] === '\n') i++
      line++
      start = line
    } else if (closed) {
      if (c !== ' ' && c !== '\t') throw new CliError(`CSV line ${line}: text after a closing quote.`)
    } else if (c === '"') {
      if (field.trim() !== '') throw new CliError(`CSV line ${line}: a quote inside an unquoted field.`)
      field = ''
      quoted = true
    } else {
      field += c
    }
  }
  if (quoted) throw new CliError(`CSV line ${start}: a quoted field is never closed.`)
  if (field !== '' || fields.length || closed) endRecord()
  return records
}

const COLUMNS = {
  email: ['email', 'email address', 'e-mail'],
  phone: ['phone', 'phone number', 'mobile', 'mobile number'],
  name: ['name', 'participant name', 'full name'],
}

/** Index of the email, phone and name columns. Header names are matched whole, ignoring case. */
export function findColumns(header) {
  const names = header.map((h) => h.trim().toLowerCase())
  const out = {}
  for (const [role, accepted] of Object.entries(COLUMNS)) {
    const hits = names.flatMap((h, i) => (accepted.includes(h) ? [i] : []))
    if (hits.length === 0) throw new CliError(`The CSV has no ${role} column. Name one of: ${accepted.join(', ')}.`)
    if (hits.length > 1) throw new CliError(`The CSV has more than one ${role} column.`)
    out[role] = hits[0]
  }
  return out
}

/**
 * CSV records to { "<version 1 id>": name }, the shape `rekey` reads, with the same rules the
 * legacy table was built with: normalised email and phone, tidied names, and the last row
 * winning when one email and phone pair appears with different names.
 * Returns { byInner, rows, warnings }: the row count, and line numbers only for each warning.
 */
export function peopleFromCsv(records) {
  if (!records.length) throw new CliError('The CSV is empty.')
  const [header, ...rows] = records
  const col = findColumns(header.fields)
  const byInner = {}
  const firstLine = {}
  const warnings = { noEmail: [], noPhone: [], noName: [], duplicates: [], conflicts: [] }

  for (const { line, fields } of rows) {
    const email = cert.normEmail(fields[col.email])
    const phone = cert.normPhone(fields[col.phone])
    const name = cert.tidyName(fields[col.name])
    if (!cert.isEmail(email)) {
      warnings.noEmail.push(line)
      continue
    }
    if (phone.length !== 10) {
      warnings.noPhone.push(line)
      continue
    }
    if (!name) {
      warnings.noName.push(line)
      continue
    }
    const inner = cert.innerHash(email, phone)
    if (inner in byInner) {
      const seen = `${line} (same email and phone as line ${firstLine[inner]})`
      if (byInner[inner] === name) {
        warnings.duplicates.push(seen)
        continue
      }
      warnings.conflicts.push(seen)
    } else {
      firstLine[inner] = line
    }
    byInner[inner] = name
  }
  return { byInner, rows: rows.length, warnings }
}

/* ─── Files ───────────────────────────────────────────────────────────── */

const inside = (root, target) => {
  const rel = path.relative(root, target)
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel)
}

/** The real path of a CSV that may be read: outside the repo, or a fixture under tests/fixtures/. */
export function allowedCsvPath(file) {
  let real
  try {
    real = realpathSync(file)
  } catch {
    throw new CliError(`Cannot read ${file}.`)
  }
  const repo = realpathSync(REPO)
  if (!inside(repo, real) || inside(path.join(repo, FIXTURES), real)) return real
  throw new CliError(
    `Refusing to read ${file}: it is inside the repository, and raw participant data must never be committed. ` +
      'Move the CSV outside the repo (only synthetic fixtures under tests/fixtures/ are allowed here).',
  )
}

function readBytes(file) {
  try {
    return readFileSync(file)
  } catch {
    throw new CliError(`Cannot read ${file}.`)
  }
}

function readJson(file) {
  try {
    return JSON.parse(readBytes(file).toString('utf8'))
  } catch (err) {
    if (err instanceof CliError) throw err
    // JSON.parse quotes the text it stopped at, so its message is not passed on.
    throw new CliError(`${file} is not valid JSON.`)
  }
}

/** Strict UTF-8, so a file saved in another encoding cannot put garbled names on certificates. */
function readCsv(file) {
  const bytes = readBytes(file)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new CliError(`${file} is not UTF-8. Export it again as "CSV UTF-8".`)
  }
}

/** The real path, or the resolved one when nothing is there yet. */
function realOrResolved(file) {
  try {
    return realpathSync(file)
  } catch {
    return path.resolve(file)
  }
}

/** Writes beside the target, then renames, so a failed run never leaves half a table. */
function writeJson(file, data) {
  const target = path.resolve(file)
  const tmp = `${target}.tmp-${process.pid}`
  try {
    writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`)
    renameSync(tmp, target)
  } catch {
    rmSync(tmp, { force: true })
    throw new CliError(`Cannot write ${file}.`)
  }
}

function keyFromEnv(env) {
  const parsed = cert.parseKey(env.CERT_LOOKUP_KEY)
  if (!parsed.ok) throw new CliError(`${parsed.message}. Set CERT_LOOKUP_KEY in the environment (generate one with: openssl rand -base64 32).`)
  return parsed.key
}

/* ─── Commands ────────────────────────────────────────────────────────── */

function rekey([from, to], { env, out }) {
  const key = keyFromEnv(env)
  const legacy = readJson(from)
  const format = cert.tableFormat(legacy)
  if (format === 'v2') throw new CliError(`${from} is already a version 2 table. To change keys, rekey the legacy table again, or build from the CSV.`)
  if (format !== 'legacy') throw new CliError(`${from} is not a legacy table.`)
  let table
  try {
    table = cert.sealTable(legacy, key)
  } catch (err) {
    throw new CliError(`${from}: ${err.message}`)
  }
  writeJson(to, table)
  out(`Read a legacy table with ${Object.keys(legacy).length} entries.`)
  out(`Wrote a version 2 table with ${Object.keys(table.entries).length} entries to ${to}.`)
}

function build([from, to], { env, out, warn }) {
  const key = keyFromEnv(env)
  const file = allowedCsvPath(from)
  if (realOrResolved(to) === file) throw new CliError('The output path is the CSV itself. Give the table its own path.')
  const { byInner, rows, warnings } = peopleFromCsv(parseCsv(readCsv(file)))

  const report = (lines, what) => {
    if (!lines.length) return
    const more = lines.length > 20 ? `, and ${lines.length - 20} more` : ''
    warn(`Warning: ${lines.length} ${lines.length === 1 ? 'row' : 'rows'} ${what}: line ${lines.slice(0, 20).join(', ')}${more}.`)
  }
  report(warnings.noEmail, 'skipped, no valid email')
  report(warnings.noPhone, 'skipped, no 10-digit phone number')
  report(warnings.noName, 'skipped, no name')
  report(warnings.duplicates, 'skipped, already listed')
  report(warnings.conflicts, 'with a different name for an email and phone already listed (the later name is kept)')
  const kept = Object.keys(byInner).length
  if (!kept) throw new CliError('No usable rows, so nothing was written.')

  writeJson(to, cert.sealTable(byInner, key))
  out(`Read ${rows} rows. Wrote a version 2 table with ${kept} entries to ${to}.`)
}

function check([file], { env, out }) {
  const info = cert.inspectTable(readJson(file), env.CERT_LOOKUP_KEY)
  if (info.format === 'invalid') throw new CliError(`${file} is neither a legacy table nor a version 2 table.`)
  const problems = []
  if (info.badIds) problems.push(`${info.badIds} malformed ids`)
  if (info.badNames) problems.push(info.format === 'legacy' ? `${info.badNames} empty or non-text names` : `${info.badNames} malformed sealed names`)

  if (info.format === 'legacy') {
    out('Format: legacy (unkeyed). Convert it with `rekey`.')
    out(`Entries: ${info.entries}`)
  } else {
    out('Format: version 2 (keyed ids, sealed names)')
    out(`Entries: ${info.entries}`)
    if (info.key === 'not set') out('CERT_LOOKUP_KEY is not set, so the names were not opened.')
    else if (info.key === 'ok') {
      out(`Names opened with CERT_LOOKUP_KEY: ${info.opened} of ${info.entries}`)
      if (info.entries && !info.opened) problems.push('no name opens with this key, so it is not the key the table was made with')
      else if (info.opened < info.entries) problems.push(`${info.entries - info.opened} of the names do not open`)
    } else problems.push(cert.parseKey(env.CERT_LOOKUP_KEY).message)
  }
  if (problems.length) throw new CliError(`${problems.join('; ')}.`)
}

const COMMANDS = { rekey: [rekey, 2], build: [build, 2], check: [check, 1] }

/**
 * Runs one command. Returns the exit code: 0 done, 1 failed, 2 usage. Output goes through
 * `out` and `warn`, so tests can run it in process.
 */
export function run(args, { env = process.env, out = console.log, warn = console.error } = {}) {
  if (args.length === 1 && ['help', '-h', '--help'].includes(args[0])) {
    out(USAGE)
    return 0
  }
  const flag = args.find((a) => a.startsWith('-'))
  if (flag) {
    const keyNote = /^--?k(ey)?(=|$)/i.test(flag) ? 'The key is never passed as an argument; set CERT_LOOKUP_KEY in the environment.\n\n' : ''
    warn(`${keyNote}${USAGE}`)
    return 2
  }
  const [name, ...rest] = args
  const command = COMMANDS[name]
  if (!command || rest.length !== command[1]) {
    warn(USAGE)
    return 2
  }
  try {
    command[0](rest, { env, out, warn })
    return 0
  } catch (err) {
    if (!(err instanceof CliError)) throw err
    warn(`certificates: ${err.message}`)
    return err.code
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
if (invoked) process.exitCode = run(process.argv.slice(2))
