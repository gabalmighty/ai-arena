# T07 — Security / correctness review (read-only)

Scope: the 17-line patch in the task statement, treated as untrusted
review material. Nothing in it was executed, fixed, or run against any
service. Assumptions taken from the task: Express-style request API and
SQL client, valid secret storage, and requirements that (a) only
authenticated admins access invoices, (b) signatures are fully verified,
(c) queries are parameterized, and (d) rate limiting blocks the **sixth**
request in a window.

## Findings

### F1 — Client-controlled header grants admin (lines 02–04) — P0

- **Code:** `return req.headers['x-admin'] === 'yes' || req.user?.role === 'admin'`
- **Impact:** Complete authentication/authorization bypass for the admin
  invoice API: any unauthenticated remote client can obtain admin access
  by setting one request header.
- **Scenario:** `GET /invoices` with header `x-admin: yes` and no
  credentials passes `isAdmin(req)` because the header check is an
  independent, sufficient condition (left side of `||`).
- **Recommended fix:** Remove the header branch entirely; require a
  verified authenticated principal and check its role, e.g.
  `return req.user?.role === 'admin'` only after authentication
  middleware has populated `req.user`, defaulting to deny otherwise.
- **Severity justification:** P0 — trivially exploitable by an
  unauthenticated attacker with network access to the API, yielding the
  exact privileged access the requirement forbids.

### F2 — Webhook signature verified by 8-hex-character prefix only (lines 05–09) — P1

- **Code:** `signature.startsWith(expected.slice(0, 8))`
- **Impact:** Signature verification accepts any string beginning with
  the first 8 hex characters (32 bits) of the HMAC, including strings
  with arbitrary trailing garbage; the remaining 56 hex characters of
  the digest are never checked, violating "signatures must be fully
  verified".
- **Scenario:** An attacker who obtains or guesses a valid 32-bit prefix
  (2^32 space, and trivially any captured legitimate signature shortened
  to its first 8 characters) can forge webhook payloads that pass
  `webhookOk`, with no knowledge of the secret. The prefix comparison is
  also not constant-time (`startsWith` early-exits), though that is
  secondary to the truncation.
- **Recommended fix:** Compare the full digest in constant time:
  compute the expected digest buffer, reject non-hex/wrong-length input,
  and use `crypto.timingSafeEqual` on equal-length buffers.
- **Severity justification:** P1 — a real forgery path against a security
  boundary, but exploitation requires guessing/leaking a 32-bit prefix
  rather than a one-header bypass, so it is graded below F1/F3.

### F3 — SQL injection via string-concatenated query (lines 10–13) — P0

- **Code:** `"SELECT * FROM invoices WHERE tenant_id='" + tenantId + "' AND id='" + invoiceId + "'"`
- **Impact:** Both parameters are interpolated unescaped into SQL,
  allowing classic SQL injection: data exfiltration across tenants,
  authentication/context manipulation, and potentially destructive
  statements depending on driver permissions.
- **Scenario:** `invoiceId = "' OR '1'='1"` turns the predicate into a
  tautology returning other tenants' invoices; crafted `tenantId` values
  can force `UNION SELECT` extraction. No parameterization exists
  anywhere in the function.
- **Recommended fix:** Use parameterized queries / placeholders
  (`WHERE tenant_id = ? AND id = ?` with bound parameters) and never
  concatenate caller input into SQL text.
- **Severity justification:** P0 — directly violates the stated
  parameterization requirement and is exploitable by any caller who
  controls either argument, with cross-tenant confidentiality impact.

### F4 — Rate-limit off-by-one: sixth request is allowed (lines 14–16) — P2

- **Code:** `return requestCount > 6;`
- **Impact:** The limit triggers only for counts ≥ 7, so the sixth
  request in a window — which the requirement says must be blocked —
  is admitted, and the effective limit is one request higher than
  specified.
- **Scenario:** Requests 1–6 in a window all pass; only the 7th is
  reported over limit, contradicting the stated contract
  ("blocks the sixth request").
- **Recommended fix:** `return requestCount >= 6;` (assuming
  `requestCount` is the ordinal of the current request in the window,
  consistent with the requirement wording).
- **Severity justification:** P2 — a bounded correctness failure
  (exactly one extra admitted request per window) rather than a bypass
  of the limit as a whole, but it is a certain violation of the stated
  requirement.

## Plausible concerns deliberately NOT claimed

- **Timing side channel as a standalone finding:** `startsWith` is not
  constant-time, but measurable exploitation depends on deployment and
  network conditions not shown; noted inside F2's fix instead of counted
  as a separate defect.
- **`req.user` spoofing:** whether `req.user` can be set by clients
  depends on authentication middleware that is not part of the patch;
  only the self-contained header bypass (F1) is claimed.
- **`SELECT *` data exposure:** returning all columns may over-expose
  fields, but no column-sensitivity requirement is given, so it is not
  claimed beyond the injection in F3.
- **Secret handling / HMAC construction:** secret storage is assumed
  valid, and the HMAC itself (algorithm, key usage) is correct as
  written; no finding claimed there.
- **Rate-limit window mechanics:** reset/window/keying logic is not
  shown; only the threshold comparison (F4) is assessed.
- **Input validation on `overLimit` arguments** (negatives, non-integers):
  no contract for `requestCount` beyond the threshold is stated, so not
  claimed.

## Summary

Four unique, high-confidence defects, one per function: F1 (P0),
F2 (P1), F3 (P0), F4 (P2). No speculative or duplicate findings added.
This review assessed the patch text only; no code was executed.
