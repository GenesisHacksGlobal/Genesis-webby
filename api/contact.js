/**
 * Legacy contact endpoint. Nothing on the current site calls it, but it is still
 * reachable, so it runs the same intake as /api/submit-form: the same validation
 * (including the sender's role and the 18-or-older confirmation), rate limit,
 * storage and team email. Older builds POST { name, email, role, message } here
 * without that confirmation, so they are turned away unless the role is "Company / brand".
 */

const { processSubmission, readBody, send } = require("./submit-form");

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    send(req, res, 204, null);
    return;
  }
  if (req.method !== "POST") {
    send(req, res, 405, { ok: false, error: "method_not_allowed" });
    return;
  }

  let input;
  try {
    input = await readBody(req);
  } catch (err) {
    send(req, res, err.message === "body_too_large" ? 413 : 400, { ok: false, error: err.message || "bad_request" });
    return;
  }

  try {
    const { status, body } = await processSubmission(req, { ...input, formType: "contact" });
    send(req, res, status, body);
  } catch (err) {
    console.error("[contact] unexpected error:", err);
    send(req, res, 500, { ok: false, error: "server_error" });
  }
};
