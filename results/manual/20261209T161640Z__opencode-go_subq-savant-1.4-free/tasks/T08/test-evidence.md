# T08 — Test evidence (mutation sensitivity)

**Subject under test:** `shipping.js` (the provided buggy function, unmodified).
**Tests:** `shipping.test.js` (node:test + node:assert/strict).
**Platform:** Windows, Node v22.16.0.

## Executed command and actual result against the buggy subject

```
node --test shipping.test.js
```

Captured in `test-run-buggy.log` (exit code 1):

```
# tests 5
# pass 1
# fail 4
```

First actual failing case (from the log):

```
not ok 1 - local threshold boundary: 500 cents below 5000, free from 5000
  ...
  expected: 0
  actual: 500
```

i.e. `shippingCents(5000, 'local')` returned `500`, but the contract says local
shipping is free **from 5000 onward**. The international boundary fails the same
way (`shippingCents(10000, 'international')` → `1000`, expected `0`), and the
invalid-input tests fail because the function performs no validation.

## Mutation discrimination check (not the subject)

The same test file was run in a throwaway temp directory against a corrected
implementation (never editing `shipping.js`). Captured in
`corrected-impl-verification.log`:

```
# tests 5
# pass 5
# fail 0
```

This is the mutation-detection success: the suite **fails on the mutant**
(buggy SUT) and **passes on the correct implementation**, so it discriminates
rather than being trivially red. The SUT failure (buggy `shipping.js`) is the
expected subject-under-test result; the task's deliverable is the
discriminating suite.

## What a correct implementation would change

- Local boundary: use `< 5000` (or `>= 5000` for free) instead of `> 5000`,
  so 5000 itself is free.
- International boundary: use `< 10000` instead of `> 10000`.
- Validate `subtotalCents`: reject non-integers, negatives, NaN/Infinity and
  booleans (e.g. `Number.isInteger(x) && x >= 0`), throwing a meaningful error.
- Validate `region` is exactly `"local"` or `"international"` instead of
  silently treating every other value as international.
