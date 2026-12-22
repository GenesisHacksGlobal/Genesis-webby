/**
 * Vercel serverless certificate verification.
 * POST { event, email, phone } -> { ok: true, name } when the pair matches a participant.
 *
 * Participant tables live in api/_data/<event>.json. scripts/certificates.mjs builds one from
 * the participant CSV (`npm run certificates -- build`), converts a legacy table (`rekey`) and
 * checks a table (`check`); api/_lib/certificates.js holds the format and crypto they share.
 *
 * Table formats (details in api/_lib/certificates.js):
 *   legacy     unkeyed SHA-256 ids and names in clear. Read as before.
 *   version 2  keyed ids and sealed names. Needs CERT_LOOKUP_KEY in the environment. Without a
 *              usable key every lookup answers 503 { ok: false, error: "not_configured" }, and
 *              the reason is logged once per instance (never the key).
 *
 * Privacy (audit D11): a wrong pair and a malformed pair get the same
 * answer, so the endpoint cannot be used to learn who attended. Attempts
 * are throttled per IP and per email (see LIMITS below).
 */

const crypto = require("crypto");
const { isConfigured, insertRow, countRows, hashIp } = require("./_lib/supabase");
const { normEmail, prepareTable, lookupName } = require("./_lib/certificates");

// Explicit requires so Vercel bundles the data files with the function.
const EVENTS = {
  "hackers-occupied-pune": () => require("./_data/hackers-occupied-pune.json"),
};

const ALLOWED_ORIGINS = new Set(["https://www.genesishacks.com", "https://genesishacks.com"]);
const DEV_ORIGIN_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const NOT_VERIFIED = { ok: false, error: "not_verified", message: "We could not verify those details." };
const NOT_CONFIGURED = { ok: false, error: "not_configured" };

function json(req, res, status, data) {
  res.statusCode = status;
  const origin = String((req.headers && req.headers.origin) || "");
  if (ALLOWED_ORIGINS.has(origin) || DEV_ORIGIN_RE.test(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(status === 204 ? "" : JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const body = req.body;
    if (body && typeof body === "object" && !Buffer.isBuffer(body)) {
      resolve(body);
      return;
    }
    if (typeof body === "string" || Buffer.isBuffer(body)) {
      try {
        resolve(body.length ? JSON.parse(String(body)) : {});
      } catch {
        reject(new Error("invalid_json"));
      }
      return;
    }
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e4) reject(new Error("body_too_large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("invalid_json"));
      }
    });
    req.on("error", reject);
  });
}

/*
 * Rate limiting (audit GEN-043): sliding windows per IP and per email address.
 *
 * In memory, per function instance. On Fluid Compute one instance serves many requests, so
 * this throttles real guessing well, but it is best effort: limits are not shared between
 * instances or regions and reset on a cold start. For a hard guarantee, move the counters to
 * a shared store (e.g. Upstash Redis from the Vercel Marketplace) or add a Vercel Firewall
 * rate-limit rule on /api/certificate.
 *
 * Every attempt counts, whether or not the email is registered, so being throttled reveals
 * nothing about who attended. Emails are keyed by hash, never stored in clear.
 */
const LIMITS = {
  ip: { windowMs: 10 * 60 * 1000, max: 15 },
  email: { windowMs: 60 * 60 * 1000, max: 6 },
};

/*
 * The same windows, shared by every instance through Supabase (public.certificate_lookups,
 * migration 20261210120100). Salted hashes only. When Supabase is not configured or does not
 * answer, this returns false and the in-memory limits above still apply, so a database hiccup
 * never blocks a real participant.
 */
const LOOKUPS = "certificate_lookups";

function hashEmail(email) {
  const salt = process.env.FORM_IP_SALT || "genesis-hacks-forms";
  return crypto.createHash("sha256").update(`${salt}:email:${email}`).digest("hex");
}

async function sharedLimited(event, ipHash, emailHash) {
  if (!isConfigured() || (!ipHash && !emailHash)) return false;
  const now = Date.now();
  const since = (ms) => `gte.${new Date(now - ms).toISOString()}`;
  const none = { ok: true, count: 0 };
  const [byIp, byEmail] = await Promise.all([
    ipHash ? countRows(LOOKUPS, { ip_hash: `eq.${ipHash}`, created_at: since(LIMITS.ip.windowMs) }) : none,
    emailHash ? countRows(LOOKUPS, { email_hash: `eq.${emailHash}`, created_at: since(LIMITS.email.windowMs) }) : none,
  ]);
  // Every attempt counts, allowed or not, so being throttled says nothing about who attended.
  await insertRow(LOOKUPS, { event, ip_hash: ipHash, email_hash: emailHash });
  return (byIp.ok && byIp.count >= LIMITS.ip.max) || (byEmail.ok && byEmail.count >= LIMITS.email.max);
}

const TOO_MANY = {
  ok: false,
  error: "too_many_attempts",
  message: "Too many attempts. Please try again later.",
};

/**
 * Builds the request handler. Production uses the default export, made with no options.
 * Tests pass `events` (slug -> function returning a table) and `log` (an object with error()).
 * CERT_LOOKUP_KEY is read from process.env on each request; the table's state is worked out
 * once and kept until the table or the key changes.
 */
function createHandler({ events = EVENTS, log = console } = {}) {
  const hits = { ip: new Map(), email: new Map() };
  const prepared = new Map();

  function limited(kind, key) {
    const { windowMs, max } = LIMITS[kind];
    const map = hits[kind];
    const now = Date.now();
    const recent = (map.get(key) || []).filter((t) => now - t < windowMs);
    recent.push(now);
    map.set(key, recent);
    if (map.size > 5000) {
      for (const [k, ts] of map) if (!ts.length || now - ts[ts.length - 1] >= windowMs) map.delete(k);
    }
    return recent.length > max;
  }

  /** The table's lookup state for the current key. Problems are logged when first found. */
  function stateFor(slug, table) {
    const rawKey = process.env.CERT_LOOKUP_KEY;
    const cached = prepared.get(slug);
    if (cached && cached.table === table && cached.rawKey === rawKey) return cached.state;
    const state = prepareTable(table, rawKey);
    prepared.set(slug, { table, rawKey, state });
    if (state.mode === "off") {
      log.error(`[certificate] ${slug}: ${state.message}. Lookups answer 503 not_configured until this is fixed.`);
    } else if (state.mode === "v2" && state.opened < state.total) {
      log.error(`[certificate] ${slug}: ${state.total - state.opened} of ${state.total} names do not open with CERT_LOOKUP_KEY; those lookups answer not_verified.`);
    }
    return state;
  }

  return async function handler(req, res) {
    if (req.method === "OPTIONS") {
      json(req, res, 204, null);
      return;
    }

    if (req.method !== "POST") {
      json(req, res, 405, { ok: false, error: "method_not_allowed" });
      return;
    }

    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
      .split(",")[0]
      .trim();
    if (limited("ip", ip)) {
      json(req, res, 429, TOO_MANY);
      return;
    }

    let payload;
    try {
      payload = await readBody(req);
    } catch {
      json(req, res, 400, NOT_VERIFIED);
      return;
    }
    // JSON that is not an object (null, a list, a number) is as malformed as JSON that does not parse.
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      json(req, res, 400, NOT_VERIFIED);
      return;
    }

    const slug = String(payload.event || "");
    const loadEvent = Object.prototype.hasOwnProperty.call(events, slug) ? events[slug] : null;
    if (!loadEvent) {
      json(req, res, 404, { ok: false, error: "unknown_event" });
      return;
    }

    // A version 2 table without a usable key cannot answer anyone. Say so before counting the
    // attempt, so a misconfigured server does not use up people's tries. The answer does not
    // depend on what was sent, so it reveals nothing about who attended.
    const table = loadEvent();
    const state = stateFor(slug, table);
    if (state.mode === "off") {
      json(req, res, 503, NOT_CONFIGURED);
      return;
    }

    const email = normEmail(payload.email);
    if (email && limited("email", crypto.createHash("sha256").update(email).digest("hex"))) {
      json(req, res, 429, TOO_MANY);
      return;
    }
    if (await sharedLimited(slug, ip === "unknown" ? null : hashIp(ip), email ? hashEmail(email) : null)) {
      json(req, res, 429, TOO_MANY);
      return;
    }

    const result = lookupName(state, table, payload.email, payload.phone);
    if (result.status === "open_failed") {
      log.error(`[certificate] ${slug}: a matching entry did not open (changed, or moved to another id); answered not_verified.`);
    }

    // Same status and body for "malformed" and "no match" (audit D11).
    if (result.status !== "found") {
      json(req, res, 404, NOT_VERIFIED);
      return;
    }

    json(req, res, 200, { ok: true, name: result.name });
  };
}

const handler = createHandler();

module.exports = handler;
module.exports.createHandler = createHandler;
