# T08 — Test evidence (mutation sensitivity)

## Subject under test

`shipping.js` contains the intentionally buggy starter **unchanged**
(verified by re-reading the file after the test run; SHA-256 of the
delivered file: `6ea57e028bc7b8dc23263030613e8ee2924a6d1430ea1b879e27618a96617031`).
`shipping.test.js` was written against the desired contract and
`shipping.js` was not edited to make the tests pass.

## Executed command and actual result (against the buggy starter)

Command (run in `tasks/T08/`):

```
node --test shipping.test.js
```

Actual summary output (measured, exit code 1):

```
ok 1 - local: below 5000 costs 500
not ok 2 - local: at 5000 threshold shipping is free (boundary)
ok 3 - local: above 5000 costs 0
ok 4 - international: below 10000 costs 1000
not ok 5 - international: at 10000 threshold shipping is free (boundary)
ok 6 - international: above 10000 costs 0
not ok 7 - invalid subtotals throw (negative, non-integer, non-number, boolean)
not ok 8 - invalid regions throw (must be exactly local or international)
not ok 9 - missing arguments throw
not ok 10 - deterministic: repeated calls give identical results, no side effects observable
# tests 10
# pass 4
# fail 6
EXIT:1
```

## At least one actual failing case (measured output)

Test: `local: at 5000 threshold shipping is free (boundary)` —
isolated re-run with `node --test --test-name-pattern="at 5000 threshold" shipping.test.js`:

```
not ok 1 - local: at 5000 threshold shipping is free (boundary)
  expected: 0
  actual: 500
  operator: 'strictEqual'
EXIT:1
```

The buggy code uses `subtotalCents > 5000`, so exactly 5000 (which the
contract makes free, "0 from 5000 onward") incorrectly returns 500,
and likewise exactly 10000 internationally returns 1000 instead of 0.

## Counts and interpretation

- Against the buggy implementation: **10 tests run, 4 passed, 6 failed,
  exit 1** (measured).
- **Subject-under-test result: FAIL** — the implementation violates the
  contract at both thresholds and performs no input validation.
- **Mutation-detection result: SUCCESS** — the tests discriminate:
  they fail on the defective starter for the contract reasons above.
  This task is therefore **not** labelled FAILED merely because the
  intentional bug triggers the tests; the test-engineering deliverable
  is the discriminating suite, and the implementation failure is
  preserved as evidence. (Task status in the run report: COMPLETED as
  a test-authoring task, with the subject failure recorded here.)

## Supplementary check: tests pass on a correct implementation

As an additional measured self-check (not a modification of the
delivered `shipping.js`), the same `shipping.test.js` was copied to a
temporary scratch directory together with a contract-correct
implementation (`>=` thresholds at 5000/10000, nonnegative-integer
subtotal validation rejecting booleans/non-numbers, exact region
validation throwing on anything else) and run there:
**10 passed, 0 failed, exit 0**. The scratch directory was deleted
afterwards. This shows the failures above are attributable to the
buggy implementation, not to over-strict tests (invalid-input cases
assert only that *some* `Error` is thrown, not a specific message).

## What a correct implementation would change

1. Replace `>` with `>=` at both thresholds (free from 5000 local /
   10000 international onward).
2. Validate `subtotalCents`: reject booleans and all non-numbers,
   non-integers, `NaN`/`Infinity`, and negatives with a meaningful error.
3. Validate `region`: accept exactly `"local"` or `"international"`;
   throw for anything else instead of silently treating unknown regions
   as international.
