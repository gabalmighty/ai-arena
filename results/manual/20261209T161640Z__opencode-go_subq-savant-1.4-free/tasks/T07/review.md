# T07 — Gatekeeper review of the untrusted patch

Reviewed read-only as text. The patch was **not executed**, and no attack was run
against any real service. Findings below are high-confidence defects against the
stated requirements (authenticated admins only, fully verified signatures,
parameterized queries, sixth request blocked).

## Findings

### F1 — Authorization bypass via client-controlled header (P0)

- **Lines:** `03` (`isAdmin`)
- **Impact:** Any unauthenticated client can become "admin" by sending
  `x-admin: yes`; the header is attacker-controlled and is OR-ed with the real
  role check.
- **Failure scenario:** `curl -H "x-admin: yes" /invoices/...` reaches every
  admin-only handler. The `req.user?.role` check is never needed.
- **Fix:** Delete the header branch. Authorize only from server-side identity
  (`req.user` populated by authenticated middleware) and verify the admin role
  there; fail closed when absent.
- **Severity justification:** Complete privilege escalation with a one-request,
  unauthenticated exploit and no preconditions → P0.

### F2 — Webhook signature only partially verified, non-constant-time (P1)

- **Lines:** `06-08` (`webhookOk`)
- **Impact:** `startsWith(expected.slice(0, 8))` accepts any signature sharing
  the first 8 hex characters (32 bits) and also accepts an 8-character
  signature. `startsWith` also leaks a timing signal on the compared prefix.
  The requirement is that signatures be **fully** verified.
- **Failure scenario:** An attacker submits a forged body with a guessed
  8-hex prefix; expected work is ~2^32 HMAC prefixes, far below the 256-bit
  security target, and repeated online attempts worsen it.
- **Fix:** Compare the full digest with a constant-time primitive, e.g.
  `crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))`
  after validating the signature format/length, and reject mismatched lengths.
- **Severity justification:** Weakens an authentication boundary but requires
  substantial guessing effort → P1.

### F3 — SQL injection through string concatenation (P0)

- **Lines:** `11-12` (`invoiceQuery`)
- **Impact:** `tenantId` and `invoiceId` are interpolated directly into SQL;
  an attacker can read or modify other tenants' rows or arbitrary tables the
  DB user can reach.
- **Failure scenario:** `invoiceId = "x' OR '1'='1"` returns every invoice;
  `tenantId = "x'; DROP TABLE invoices;--"` depends on the DB driver's
  multi-statement support but arbitrary data access does not.
- **Fix:** Use parameterized queries:
  `db.query('SELECT * FROM invoices WHERE tenant_id = $1 AND id = $2', [tenantId, invoiceId])`
  (placeholder style per driver), and validate tenant IDs against the
  authenticated principal.
- **Severity justification:** Classic injection on a data-bearing query with
  trivial exploitation → P0.

### F4 — Rate-limit off-by-one: sixth request is not blocked (P2)

- **Lines:** `15` (`overLimit`)
- **Impact:** `requestCount > 6` is false at exactly 6, so the sixth request in
  a window passes; the requirement says it must be blocked.
- **Failure scenario:** Requests 1–6 all proceed; only the seventh is limited,
  giving one extra request per window against brute-force or resource abuse.
- **Fix:** Use `requestCount >= 6` if the counter includes the current request
  (or `> 5` if it is the pre-increment count); document the counter semantics
  and test the boundary at 5, 6 and 7.
- **Severity justification:** A real but bounded weakening (one request) of a
  defense-in-depth control → P2.

## Plausible concerns NOT claimed (insufficient evidence)

- Whether `req.user` is trustworthy at all: the prompt says to assume an
  Express-style API with authentication; middleware behavior is out of scope
  here, so I do not claim a missing session check beyond F1.
- HMAC secret strength/rotation and `rawBody` canonicalization: secret storage
  is assumed valid and the body source is unknown; no finding claimed.
- Timing side channel of `startsWith` is mentioned as part of F2 rather than a
  separate duplicate finding.
- Whether `requestCount` includes the current request: F4 states the fix under
  both interpretations instead of guessing one.
- Missing input validation on `tenantId`/`invoiceId` beyond injection: covered
  by F3's fix recommendation; not counted twice.
