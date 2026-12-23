/**
 * Certificate lookup tables: one implementation shared by the API (api/certificate.js), the
 * command-line tool (scripts/certificates.mjs) and the tests (tests/certificates.test.mjs).
 *
 * A table lives in api/_data/<event>.json, in one of two formats.
 *
 *   Legacy (version 1): { "<sha256hex(email|phone)>": "<name>" }
 *     Unkeyed. Still read, so certificates keep working until the table is converted with
 *     `rekey`, which should happen as soon as CERT_LOOKUP_KEY is set.
 *
 *   Version 2: { "version": 2, "entries": { "<lookupId>": "<sealedName>" } }
 *     inner      = sha256hex(normEmail + "|" + normPhone)          the version 1 id
 *     lookupId   = hex(HMAC-SHA256(key, "lookup:v2:" + inner))
 *     nameKey    = HMAC-SHA256(key, "name:v2")                     32 raw bytes
 *     sealedName = base64url(iv[12] ‖ ciphertext ‖ tag[16]), AES-256-GCM under nameKey with a
 *                  random IV and AAD = the lookupId (its hex text, as UTF-8 bytes)
 *     Both the ids and the names depend on the key. The id is derived from the version 1 id,
 *     so a legacy table converts without the raw CSV.
 *
 * The key is CERT_LOOKUP_KEY: base64 (standard or URL-safe) or hex, at least 32 bytes decoded.
 * Nothing in this module logs, and no message it returns contains a key, name, email or phone.
 */

const crypto = require("crypto");

const VERSION = 2;
const MIN_KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ID_RE = /^[0-9a-f]{64}$/;
const SEALED_RE = /^[A-Za-z0-9_-]+$/;

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/* ─── Normalisation (the legacy table was built with exactly these) ─────── */

/** Text and numbers as text; anything else a request may carry (null, a list, an object) as "". */
const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
/** Trimmed and lowercased. */
const normEmail = (v) => text(v).trim().toLowerCase();
/** Digits only, last 10: "+91 98765-43210", "09876543210" and "9876543210" are the same. */
const normPhone = (v) => text(v).replace(/\D/g, "").slice(-10);

/** A plausible email address, once normalised. */
const isEmail = (email) => EMAIL_RE.test(normEmail(email));

/** True when the pair could belong to a participant: a plausible email and 10 phone digits. */
function wellFormed(email, phone) {
  return isEmail(email) && normPhone(phone).length === 10;
}

/** The version 1 id, and the input to the version 2 lookup id. */
function innerHash(email, phone) {
  return crypto.createHash("sha256").update(`${normEmail(email)}|${normPhone(phone)}`).digest("hex");
}

/** How names were tidied when the table was built: "TEST PERSON" becomes "Test Person"; mixed-case words are kept. */
function tidyName(name) {
  return text(name)
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => (w === w.toUpperCase() || w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(" ");
}

/* ─── The key ───────────────────────────────────────────────────────────── */

const KEY_PROBLEMS = {
  missing: "CERT_LOOKUP_KEY is not set",
  malformed: "CERT_LOOKUP_KEY is not valid base64 or hex",
  short: `CERT_LOOKUP_KEY decodes to fewer than ${MIN_KEY_BYTES} bytes`,
  weak: "CERT_LOOKUP_KEY is one byte repeated",
};

/** Hex when the text is only hex digit pairs; otherwise canonical base64 or base64url; else null. */
function decodeKey(value) {
  if (/^(?:[0-9a-fA-F]{2})+$/.test(value)) return Buffer.from(value, "hex");
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]+$/.test(b64) || b64.length % 4 === 1) return null;
  const buf = Buffer.from(b64, "base64");
  // Node's decoder skips what it cannot read; re-encoding must give the same text back.
  return buf.toString("base64").replace(/=+$/, "") === b64 ? buf : null;
}

/**
 * Reads CERT_LOOKUP_KEY's value. Returns { ok: true, key } with the decoded bytes, or
 * { ok: false, problem, message }, where problem is missing, malformed, short or weak.
 */
function parseKey(raw) {
  const value = text(raw).trim();
  const fail = (problem) => ({ ok: false, problem, message: KEY_PROBLEMS[problem] });
  if (!value) return fail("missing");
  const key = decodeKey(value);
  if (!key) return fail("malformed");
  if (key.length < MIN_KEY_BYTES) return fail("short");
  if (key.every((b) => b === key[0])) return fail("weak");
  return { ok: true, key };
}

/* ─── Derivations ───────────────────────────────────────────────────────── */

const hmac = (key, message) => crypto.createHmac("sha256", key).update(message, "utf8").digest();

/** hex(HMAC-SHA256(key, "lookup:v2:" + inner)). */
function deriveLookupId(key, inner) {
  return hmac(key, `lookup:v2:${inner}`).toString("hex");
}

/** HMAC-SHA256(key, "name:v2"): the AES-256-GCM key for names. */
function deriveNameKey(key) {
  return hmac(key, "name:v2");
}

/* ─── Sealing names ─────────────────────────────────────────────────────── */

/** base64url(iv ‖ ciphertext ‖ tag), bound to its lookupId through the AAD. */
function sealName(nameKey, lookupId, name, iv = crypto.randomBytes(IV_BYTES)) {
  if (iv.length !== IV_BYTES) throw new Error(`The IV must be ${IV_BYTES} bytes.`);
  const cipher = crypto.createCipheriv("aes-256-gcm", nameKey, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(lookupId, "utf8"));
  const body = Buffer.concat([cipher.update(String(name), "utf8"), cipher.final()]);
  return Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url");
}

/**
 * The name, or null when the value is malformed, was changed, was moved to another id, or was
 * sealed under another key. GCM checks the tag inside OpenSSL, in constant time.
 */
function openName(nameKey, lookupId, sealed) {
  if (typeof sealed !== "string" || !SEALED_RE.test(sealed)) return null;
  const buf = Buffer.from(sealed, "base64url");
  if (buf.length <= IV_BYTES + TAG_BYTES) return null;
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", nameKey, buf.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(String(lookupId), "utf8"));
    decipher.setAuthTag(buf.subarray(buf.length - TAG_BYTES));
    const name = Buffer.concat([decipher.update(buf.subarray(IV_BYTES, buf.length - TAG_BYTES)), decipher.final()]).toString("utf8");
    return name || null;
  } catch {
    return null;
  }
}

/* ─── Tables ────────────────────────────────────────────────────────────── */

/** "legacy", "v2", or "invalid" (an unknown version or a broken shape). Looks at the shape only. */
function tableFormat(table) {
  if (!isPlainObject(table)) return "invalid";
  if (!hasOwn(table, "version")) return "legacy";
  return table.version === VERSION && isPlainObject(table.entries) ? "v2" : "invalid";
}

/** Counts of malformed ids and values in a legacy table. */
function legacyProblems(table) {
  let badIds = 0;
  let badNames = 0;
  for (const [id, name] of Object.entries(table)) {
    if (!ID_RE.test(id)) badIds += 1;
    if (typeof name !== "string" || !name.trim()) badNames += 1;
  }
  return { badIds, badNames };
}

/**
 * Seals { "<version 1 id>": "<name>" } into a version 2 table. `rekey` passes a legacy table;
 * `build` passes the same map made from the CSV, so both give the same ids and names.
 * Ids are sorted so the file diffs cleanly.
 */
function sealTable(byInner, key) {
  if (!isPlainObject(byInner)) throw new Error("Expected an object of version 1 ids to names.");
  const { badIds, badNames } = legacyProblems(byInner);
  if (badIds || badNames) throw new Error(`Not a valid legacy table: ${badIds} malformed ids, ${badNames} empty or non-text names.`);
  const nameKey = deriveNameKey(key);
  const rows = Object.entries(byInner).map(([inner, name]) => [deriveLookupId(key, inner), name]);
  rows.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const entries = {};
  for (const [id, name] of rows) entries[id] = sealName(nameKey, id, name);
  return { version: VERSION, entries };
}

/**
 * Validates a table and counts what is in it, for `check`. With a key it also counts how many
 * version 2 names open. Returns counts and problem labels only, never a name or an id:
 *   { format, entries, badIds, badNames, key: "not set" | "ok" | <problem>, opened }
 */
function inspectTable(table, rawKey) {
  const format = tableFormat(table);
  if (format === "invalid") return { format, entries: 0, badIds: 0, badNames: 0, key: "not checked", opened: null };
  if (format === "legacy") return { format, entries: Object.keys(table).length, ...legacyProblems(table), key: "not needed", opened: null };

  const ids = Object.keys(table.entries);
  let badIds = 0;
  let badNames = 0;
  for (const id of ids) {
    if (!ID_RE.test(id)) badIds += 1;
    const sealed = table.entries[id];
    const ok = typeof sealed === "string" && SEALED_RE.test(sealed) && Buffer.from(sealed, "base64url").length > IV_BYTES + TAG_BYTES;
    if (!ok) badNames += 1;
  }
  const result = { format, entries: ids.length, badIds, badNames, key: "not set", opened: null };
  const parsed = parseKey(rawKey);
  if (!parsed.ok) return parsed.problem === "missing" ? result : { ...result, key: parsed.problem };
  const nameKey = deriveNameKey(parsed.key);
  result.key = "ok";
  result.opened = ids.filter((id) => openName(nameKey, id, table.entries[id]) !== null).length;
  return result;
}

/**
 * Decides, once per table and key, how lookups work:
 *   { mode: "legacy" }
 *   { mode: "v2", key, nameKey }
 *   { mode: "off", problem, message }   lookups cannot work until someone fixes the setup:
 *     missing, malformed, short, weak     no usable key for a version 2 table
 *     mismatch                            a valid key that opens none of the table's names
 *     table                               a table in neither format
 * Lookups against "off" answer not_configured. Messages never contain the key.
 */
function prepareTable(table, rawKey) {
  const format = tableFormat(table);
  if (format === "legacy") return { mode: "legacy" };
  if (format === "invalid") return { mode: "off", problem: "table", message: "the table is neither a legacy map nor a version 2 table" };
  const parsed = parseKey(rawKey);
  if (!parsed.ok) return { mode: "off", problem: parsed.problem, message: parsed.message };
  const nameKey = deriveNameKey(parsed.key);
  // With another table's key every lookup would miss, and every participant would be told to
  // check their details. Tell that apart from a real miss. The right key stops at the first name.
  const ids = Object.keys(table.entries);
  if (ids.length && !ids.some((id) => openName(nameKey, id, table.entries[id]) !== null)) {
    return { mode: "off", problem: "mismatch", message: "CERT_LOOKUP_KEY opens none of the table's names; it is not the key the table was made with" };
  }
  return { mode: "v2", key: parsed.key, nameKey };
}

/**
 * One lookup against a prepared table. Returns
 *   { status: "found", name }
 *   { status: "not_found" }        no such participant, or a malformed email or phone
 *   { status: "open_failed" }      a version 2 entry matched but did not open (changed or moved)
 *   { status: "not_configured", problem }
 * Lookups are map reads by id; no secret is compared here.
 */
function lookupName(prepared, table, email, phone) {
  if (prepared.mode === "off") return { status: "not_configured", problem: prepared.problem };
  if (!wellFormed(email, phone)) return { status: "not_found" };
  const inner = innerHash(email, phone);
  if (prepared.mode === "legacy") {
    const name = hasOwn(table, inner) ? table[inner] : null;
    return typeof name === "string" && name ? { status: "found", name } : { status: "not_found" };
  }
  const id = deriveLookupId(prepared.key, inner);
  if (!hasOwn(table.entries, id)) return { status: "not_found" };
  const name = openName(prepared.nameKey, id, table.entries[id]);
  return name ? { status: "found", name } : { status: "open_failed" };
}

/** prepareTable and lookupName in one call, for scripts and tests. The API caches the first step. */
function lookup(table, email, phone, rawKey) {
  return lookupName(prepareTable(table, rawKey), table, email, phone);
}

module.exports = {
  VERSION,
  MIN_KEY_BYTES,
  normEmail,
  normPhone,
  isEmail,
  wellFormed,
  innerHash,
  tidyName,
  parseKey,
  deriveLookupId,
  deriveNameKey,
  sealName,
  openName,
  tableFormat,
  sealTable,
  inspectTable,
  prepareTable,
  lookupName,
  lookup,
};
