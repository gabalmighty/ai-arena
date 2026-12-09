const { test } = require('node:test');
const assert = require('node:assert/strict');
const { planSync } = require('./sync.js');

test('dedup: last op wins, order of last occurrences preserved', () => {
  const pending = [
    { id: 'a', baseVersion: 1, op: 'upsert', value: 'a-old' },
    { id: 'b', baseVersion: 2, op: 'upsert', value: 'b1' },
    { id: 'a', baseVersion: 1, op: 'upsert', value: 'a-new' },
  ];
  const { uploads, conflicts } = planSync(
    [
      { id: 'a', version: 1, value: 'sa', deleted: false },
      { id: 'b', version: 2, value: 'sb', deleted: false },
    ],
    pending,
  );
  assert.deepEqual(conflicts, []);
  assert.deepEqual(uploads, [
    { id: 'b', op: 'upsert', value: 'b1' },
    { id: 'a', op: 'upsert', value: 'a-new' },
  ]);
});

test('version conflict: not uploaded, conflict carries versions', () => {
  const { uploads, conflicts } = planSync(
    [{ id: 'a', version: 3, value: 's', deleted: false }],
    [{ id: 'a', baseVersion: 1, op: 'upsert', value: 'x' }],
  );
  assert.deepEqual(uploads, []);
  assert.deepEqual(conflicts, [{ id: 'a', baseVersion: 1, serverVersion: 3 }]);
});

test('deleted server record: stale resurrect conflicts, matching base uploads', () => {
  const server = [{ id: 'd', version: 5, value: null, deleted: true }];
  const stale = planSync(server, [{ id: 'd', baseVersion: 4, op: 'upsert', value: 'x' }]);
  assert.deepEqual(stale.uploads, []);
  assert.deepEqual(stale.conflicts, [{ id: 'd', baseVersion: 4, serverVersion: 5 }]);
  const fresh = planSync(server, [{ id: 'd', baseVersion: 5, op: 'upsert', value: 'x' }]);
  assert.deepEqual(fresh.uploads, [{ id: 'd', op: 'upsert', value: 'x' }]);
  assert.deepEqual(fresh.conflicts, []);
});

test('new item: baseVersion 0 uploads, nonzero base conflicts against 0', () => {
  assert.deepEqual(
    planSync([], [{ id: 'n', baseVersion: 0, op: 'upsert', value: 42 }]).uploads,
    [{ id: 'n', op: 'upsert', value: 42 }],
  );
  const bad = planSync([], [{ id: 'n', baseVersion: 2, op: 'delete' }]);
  assert.deepEqual(bad.uploads, []);
  assert.deepEqual(bad.conflicts, [{ id: 'n', baseVersion: 2, serverVersion: 0 }]);
});

test('delete upload omits value key', () => {
  const { uploads } = planSync(
    [{ id: 'a', version: 1, value: 's', deleted: false }],
    [{ id: 'a', baseVersion: 1, op: 'delete', value: 'should-be-omitted' }],
  );
  assert.deepEqual(uploads, [{ id: 'a', op: 'delete' }]);
  assert.ok(!('value' in uploads[0]));
});

test('empty inputs produce empty plan', () => {
  assert.deepEqual(planSync([], []), { uploads: [], conflicts: [] });
});

test('inputs are not mutated', () => {
  const server = [{ id: 'a', version: 1, value: { nested: [1] }, deleted: false }];
  const pending = [{ id: 'a', baseVersion: 1, op: 'upsert', value: { nested: [2] } }];
  const before = JSON.stringify({ server, pending });
  planSync(server, pending);
  assert.equal(JSON.stringify({ server, pending }), before);
  const frozen = planSync(Object.freeze(server.map((r) => Object.freeze(r))),
    Object.freeze(pending.map((r) => Object.freeze(r))));
  assert.equal(frozen.uploads.length, 1);
});

test('malformed records fail explicitly', () => {
  assert.throws(() => planSync('nope', []), TypeError);
  assert.throws(() => planSync([], null), TypeError);
  assert.throws(() => planSync(
    [
      { id: 'a', version: 1, value: 1, deleted: false },
      { id: 'a', version: 2, value: 2, deleted: false },
    ], []), /duplicate/);
  assert.throws(() => planSync([{ id: 'a', version: -1, deleted: false }], []), /version/);
  assert.throws(() => planSync([{ id: 'a', version: 1.5, deleted: false }], []), /version/);
  assert.throws(() => planSync([{ version: 1, deleted: false }], []), /id/);
  assert.throws(() => planSync([], [{ id: 'a', baseVersion: 0, op: 'patch' }]), /op/);
  assert.throws(() => planSync([], [{ id: 'a', op: 'upsert', value: 1 }]), /baseVersion/);
  assert.throws(() => planSync([], [{ id: 'a', baseVersion: -1, op: 'delete' }]), /baseVersion/);
  assert.throws(() => planSync([], [null]), TypeError);
});
